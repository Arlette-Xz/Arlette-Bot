import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { writeExif } from "#stickers";
import { db } from "#db";
import { getStickerMeta } from "./setmeta.ts";

const SEPARATORS = ["/", "|", "•"];

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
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
  command: ["s", "wm", "sticker", "stiker"],
  description: "Crea un sticker desde foto/video o cambia la metadata de otro sticker.",
  example: "s (responde a una foto)",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, prefix: usedPrefix, text } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const mediaSource = quotedRaw || raw;
    const imgMsg = mediaSource?.imageMessage;
    const vidMsg = mediaSource?.videoMessage;
    const stkMsg = mediaSource?.stickerMessage;

    if (!imgMsg && !vidMsg && !stkMsg) {
      return ctx.reply(
        `🎀 Responde a una *foto*, *video* o *sticker* para convertirlo o editarlo.\n` +
        `> Tip: usa *${usedPrefix}setmeta pack / autor* (o con *|* o *•*) para personalizarlo.`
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
    const storeMeta = getStickerMeta(userKey);

    const savedPack = dbUser?.stickerPack || storeMeta?.pack || "";
    const savedAuthor = dbUser?.stickerAuthor || storeMeta?.author || "";
    const hasSavedMeta = Boolean(dbUser?.stickerPack || dbUser?.stickerAuthor || storeMeta);

    const defaultPack = settings?.name || "Arlette-Bot";
    const defaultAuthor = dbUser?.pushName || ctx.user?.pushName || msg?.pushName || "Usuario";

    const rawArg = typeof text === "string" ? text.trim() : "";

    let packname: string;
    let author: string;

    if (rawArg.length > 0) {
      const parsed = parseMetaInput(rawArg);
      packname = parsed.packname;
      author = parsed.author;
    } else if (hasSavedMeta) {
      packname = savedPack;
      author = savedAuthor;
    } else {
      packname = defaultPack;
      author = defaultAuthor;
    }

    let tmpOut = "";
    try {
      let buffer: Buffer;
      let mimetype: string;

      if (imgMsg) {
        const stream = await downloadContentFromMessage(imgMsg, "image");
        buffer = await streamToBuffer(stream);
        mimetype = imgMsg.mimetype || "image/jpeg";
      } else if (vidMsg) {
        const stream = await downloadContentFromMessage(vidMsg, "video");
        buffer = await streamToBuffer(stream);
        mimetype = vidMsg.mimetype || "video/mp4";
      } else {
        const stream = await downloadContentFromMessage(stkMsg, "sticker");
        buffer = await streamToBuffer(stream);
        mimetype = "image/webp";
      }

      tmpOut = await writeExif(
        { mimetype, data: buffer },
        { packname, author }
      );

      const stickerBuffer = await fs.readFile(tmpOut);
      await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
    } catch (err) {
      console.error("Error en sticker:", err);
      return ctx.reply("🎀 No pude procesar ese archivo para convertirlo en sticker.");
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
