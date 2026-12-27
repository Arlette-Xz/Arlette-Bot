import { downloadContentFromMessage } from "baileys";
import { unwrapMessage, UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, saveUserPack } from "#stickers";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default {
  command: ["stickerdel", "delsticker"],
  description: "Elimina un sticker de un paquete de stickers.",
  example: "stickerdel Mi Pack",
  async execute(ctx: any) {
    const { client: sock, chat, msg, text, prefix: usedPrefix } = ctx;
    const raw = unwrapMessage(msg?.message);
    const quotedRaw = (raw?.extendedTextMessage as any)?.contextInfo?.quotedMessage
      ? unwrapMessage((raw?.extendedTextMessage as any).contextInfo.quotedMessage)
      : null;
    const stkMsg = quotedRaw?.stickerMessage;
    const parts = (text || "").trim().split(/\s+/);
    const query = parts[0] || "";
    const indexNum = Number(parts[parts.length - 1]);

    if (!query) {
      return ctx.reply(`🎀 Usa *${usedPrefix}stickerdel Paquete [número]* o responde a un sticker.`);
    }

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const pack = findPackByNameOrCode(userKey, query);
    if (!pack) {
      return ctx.reply(`🎀 No encontré el paquete *${query}*.`);
    }

    if (stkMsg) {
      const stream = await downloadContentFromMessage(stkMsg, "sticker");
      const b64 = (await streamToBuffer(stream)).toString("base64");
      const before = pack.stickers.length;
      pack.stickers = pack.stickers.filter((s) => s.dataBase64 !== b64);
      if (pack.stickers.length === before) {
        return ctx.reply(`🎀 Ese sticker no está en *${pack.name}*.`);
      }
      saveUserPack(userKey, pack);
      return ctx.reply(`🗑️ Sticker eliminado de *${pack.name}*.`);
    }

    if (Number.isInteger(indexNum) && indexNum >= 1 && indexNum <= pack.stickers.length) {
      pack.stickers.splice(indexNum - 1, 1);
      saveUserPack(userKey, pack);
      return ctx.reply(`🗑️ Sticker #${indexNum} eliminado de *${pack.name}*.`);
    }

    return ctx.reply(`🎀 Responde a un sticker o indica un número válido (1-${pack.stickers.length}).`);
  }
};
