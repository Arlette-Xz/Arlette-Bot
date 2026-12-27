import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { writeExif } from "#stickers";
import { db } from "#db";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  command: ["wm", "take"],
  description: "Cambia el pack y autor de un sticker usando tu meta guardado o uno al vuelo.",
  example: "wm Mi Pack | Mi Autor",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, prefix: usedPrefix, text } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const stkMsg = quotedRaw?.stickerMessage;
    const imgMsg = quotedRaw?.imageMessage || raw?.imageMessage;
    const vidMsg = quotedRaw?.videoMessage || raw?.videoMessage;

    if (!stkMsg && !imgMsg && !vidMsg) {
      return ctx.reply(
        `🎀 Responde a un *sticker* con *${usedPrefix}wm* para cambiarle el pack y autor.\n` +
        `> Al vuelo: *${usedPrefix}wm Mi Pack | Mi Autor*\n` +
        `> Solo uno (el otro oculto): *${usedPrefix}wm Mi Pack*`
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

    const user = db.getUser(userKey);
    const input = (text || "").trim();

    let packname = "";
    let author = "";

    if (input) {
      if (input.includes("|")) {
        const parts = input.split("|");
        packname = (parts[0] || "").trim();
        author = (parts.slice(1).join("|") || "").trim();
      } else {
        packname = input;
        author = "";
      }
    } else if (user.stickerPack || user.stickerAuthor) {
      packname = user.stickerPack;
      author = user.stickerAuthor;
    } else {
      packname = settings?.name || "Arlette-Bot";
      author = user.pushName || msg?.pushName || "Usuario";
    }

    let tmpOut = "";
    try {
      let buffer: Buffer;
      let mimetype: string;

      if (stkMsg) {
        const stream = await downloadContentFromMessage(stkMsg, "sticker");
        buffer = await streamToBuffer(stream);
        mimetype = "image/webp";
      } else if (imgMsg) {
        const stream = await downloadContentFromMessage(imgMsg, "image");
        buffer = await streamToBuffer(stream);
        mimetype = imgMsg.mimetype || "image/jpeg";
      } else {
        const stream = await downloadContentFromMessage(vidMsg, "video");
        buffer = await streamToBuffer(stream);
        mimetype = vidMsg.mimetype || "video/mp4";
      }

      tmpOut = await writeExif(
        { mimetype, data: buffer },
        { packname, author }
      );

      const stickerBuffer = await fs.readFile(tmpOut);
      await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
    } catch (err) {
      console.error("Error en wm:", err);
      return ctx.reply("🎀 No pude cambiar el meta de ese sticker.");
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
