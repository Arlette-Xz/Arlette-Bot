import { downloadContentFromMessage } from "baileys";
import { unwrapMessage, UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, saveUserPack } from "#stickers";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default {
  command: ["stickeradd", "addsticker"],
  description: "Agrega un sticker a un paquete de stickers.",
  example: "stickeradd Mi Pack",
  async execute(ctx: any) {
    const { client: sock, chat, msg, text, prefix: usedPrefix } = ctx;
    const raw = unwrapMessage(msg?.message);
    const quotedRaw = (raw?.extendedTextMessage as any)?.contextInfo?.quotedMessage
      ? unwrapMessage((raw?.extendedTextMessage as any).contextInfo.quotedMessage)
      : null;
    const stkMsg = quotedRaw?.stickerMessage || raw?.stickerMessage;

    if (!stkMsg) {
      return ctx.reply(`🎀 Responde a un sticker con *${usedPrefix}stickeradd Paquete*.`);
    }

    const query = (text || "").trim();
    if (!query) {
      return ctx.reply(`🎀 Indica el nombre o código del paquete: *${usedPrefix}stickeradd Paquete*.`);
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
    if (pack.stickers.length >= 60) {
      return ctx.reply(`🎀 El paquete *${pack.name}* ya tiene el máximo de 60 stickers.`);
    }

    const stream = await downloadContentFromMessage(stkMsg, "sticker");
    const buf = await streamToBuffer(stream);
    pack.stickers.push({ dataBase64: buf.toString("base64"), emojis: ["🎀"] });
    saveUserPack(userKey, pack);

    return ctx.reply(`🌸 Sticker agregado a *${pack.name}* (${pack.stickers.length}/60).`);
  }
};
