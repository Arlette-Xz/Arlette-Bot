import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { writeExif } from "#stickers";
import { getStickerMeta } from "./setmeta.ts";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  command: ["s", "sticker", "stiker", "robar", "take"],
  description: "Crea un sticker desde foto/video o roba otro sticker con tu meta.",
  example: "s",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const mediaSource = quotedRaw || raw;
    const imgMsg = mediaSource?.imageMessage;
    const vidMsg = mediaSource?.videoMessage;
    const stkMsg = mediaSource?.stickerMessage;

    if (!imgMsg && !vidMsg && !stkMsg) {
      return ctx.reply(
        `🎀 Responde a una *foto*, *video* o *sticker* para convertirlo o robarlo.\n` +
        `> Tip: usa *${usedPrefix}setmeta pack | autor* para personalizarlo.`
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

    const userMeta = getStickerMeta(userKey);
    const packname = userMeta ? userMeta.pack : settings?.name || "Arlette-Bot";
    const author = userMeta ? userMeta.author : ctx.user?.pushName || msg?.pushName || "Usuario";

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
