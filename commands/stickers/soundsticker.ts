import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { writeExif, sendWebpStickerWithSound, extractStickerSound } from "#stickers";
import { db } from "#db";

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
  command: ["saudio", "stickeraudio"],
  description: "Crea o envía un sticker con sonido.",
  example: "saudio Pack / Autor",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, prefix: usedPrefix, text } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const stkMsg = quotedRaw?.stickerMessage || raw?.stickerMessage;
    const audioMsg = quotedRaw?.audioMessage || raw?.audioMessage;

    if (!stkMsg) {
      return ctx.reply(
        `🎀 Responde a un *sticker* y un *audio* con *${usedPrefix}wso*.\n` +
        `> Opcional: *${usedPrefix}wso Pack / Autor*`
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

    let tmpOut = "";
    try {
      const stkStream = await downloadContentFromMessage(stkMsg, "sticker");
      const stkBuf = await streamToBuffer(stkStream);

      let audBuf: Buffer | null = null;
      if (audioMsg) {
        const audStream = await downloadContentFromMessage(audioMsg, "audio");
        audBuf = await streamToBuffer(audStream);
      } else {
        audBuf = await extractStickerSound(stkMsg);
      }

      if (!audBuf || !audBuf.length) {
        return ctx.reply(
          `🎀 Necesitas incluir o responder a un *audio* para enviar el sticker con sonido con *${usedPrefix}wso*.`
        );
      }

      tmpOut = await writeExif(
        { mimetype: "image/webp", data: stkBuf },
        { packname, author }
      );

      const finalSticker = await fs.readFile(tmpOut);
      await sendWebpStickerWithSound(sock, chat, finalSticker, audBuf, msg);
    } catch (err: any) {
      console.error("Error en wso:", err);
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
