import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import {
  writeExif,
  sendWebpStickerWithSound,
  getUserAudio,
  extractStickerSound
} from "#stickers";
import { db } from "#db";

const SEPARATORS = ["/", "|", "•"];

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function parseMetaInput(rawArg: string): { packname: string; author: string } {
  let sepIdx = -1;
  for (let i = 0; i < SEPARATORS.length; i++) {
    const idx = rawArg.indexOf(SEPARATORS[i]);
    if (idx !== -1 && (sepIdx === -1 || idx < sepIdx)) {
      sepIdx = idx;
    }
  }

  if (sepIdx !== -1) {
    return {
      packname: rawArg.slice(0, sepIdx).trim(),
      author: rawArg.slice(sepIdx + 1).trim()
    };
  }

  return {
    packname: rawArg,
    author: ""
  };
}

export default {
  command: ["stickeraudio", "saudio"],
  description: "Convierte una imagen, video o sticker en un sticker con audio.",
  example: "stickeraudio Mi Pack | Mi Autor",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const mediaSource = quotedRaw || raw;
    const imgMsg = mediaSource?.imageMessage;
    const vidMsg = mediaSource?.videoMessage;
    const stkMsg = mediaSource?.stickerMessage;

    if (!imgMsg && !vidMsg && !stkMsg) {
      return ctx.reply(
        `🎀 Responde a una *imagen*, *video* o *sticker* con *${usedPrefix}stickeraudio*.\n` +
        `> Usa un audio citado o guardado con *${usedPrefix}saveaudio*.`
      );
    }

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const rawArg = typeof text === "string" ? text.trim() : "";

    let packname: string;
    let author: string;

    if (rawArg.length > 0) {
      const parsed = parseMetaInput(rawArg);
      packname = parsed.packname;
      author = parsed.author;
    } else if (dbUser?.stickerPack || dbUser?.stickerAuthor) {
      packname = dbUser.stickerPack;
      author = dbUser.stickerAuthor;
    } else {
      packname = settings?.name || "Arlette-Bot";
      author = dbUser?.pushName || ctx.user?.pushName || msg?.pushName || "Usuario";
    }

    const quotedAudio = quotedRaw?.audioMessage || raw?.audioMessage;

    let tmpOut = "";
    try {
      let mediaBuf: Buffer;
      let mimetype: string;

      if (imgMsg) {
        const stream = await downloadContentFromMessage(imgMsg, "image");
        mediaBuf = await streamToBuffer(stream);
        mimetype = imgMsg.mimetype || "image/jpeg";
      } else if (vidMsg) {
        const stream = await downloadContentFromMessage(vidMsg, "video");
        mediaBuf = await streamToBuffer(stream);
        mimetype = vidMsg.mimetype || "video/mp4";
      } else {
        const stream = await downloadContentFromMessage(stkMsg, "sticker");
        mediaBuf = await streamToBuffer(stream);
        mimetype = "image/webp";
      }

      let audioBuf: Buffer | null = null;
      if (quotedAudio) {
        const audStream = await downloadContentFromMessage(quotedAudio, "audio");
        audioBuf = await streamToBuffer(audStream);
      } else if (stkMsg) {
        audioBuf = await extractStickerSound(stkMsg);
      }

      if (!audioBuf || !audioBuf.length) {
        audioBuf = getUserAudio(userKey);
      }

      if (!audioBuf || !audioBuf.length) {
        return ctx.reply(
          `🎀 No encontré audio citado ni audio guardado.\n` +
          `> Responde a un audio o guárdalo con *${usedPrefix}saveaudio*.`
        );
      }

      tmpOut = await writeExif({ mimetype, data: mediaBuf }, { packname, author });
      const stickerBuf = await fs.readFile(tmpOut);
      await sendWebpStickerWithSound(sock, chat, stickerBuf, audioBuf, msg);
    } catch (err: any) {
      console.error("Error en stickeraudio:", err);
      return ctx.reply(
        err?.message?.includes("1 MB")
          ? "🎀 El audio supera el límite de 1 MB para stickers con sonido."
          : "🎀 No pude crear o enviar el sticker con sonido."
      );
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
