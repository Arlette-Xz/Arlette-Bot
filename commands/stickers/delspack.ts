import { downloadContentFromMessage } from "baileys";
import { unwrapMessage, UserJid, isLidUser, normalizeNumber } from "#helper";
import { deleteUserPack, getUserPacksMap, normalizePackKey, saveUserPack } from "#stickers";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  command: ["delspack", "rmspack", "delpack"],
  description: "Borra uno de tus packs de stickers o quita un sticker citado de un pack.",
  example: "delspack Anime",
  async execute(ctx: any) {
    const { client: sock, chat, msg, text, prefix: usedPrefix } = ctx;

    const packName = (text || "").trim();
    if (!packName) {
      return ctx.reply(
        `🎀 Indica el nombre del pack.\n` +
        `> Borrar pack: *${usedPrefix}delspack Nombre del Pack*\n` +
        `> Quitar sticker: responde a un sticker con *${usedPrefix}delspack Nombre del Pack*`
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

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;
    const stkMsg = quotedRaw?.stickerMessage;

    if (stkMsg) {
      const key = normalizePackKey(packName);
      const pack = getUserPacksMap(userKey).get(key);
      if (!pack) {
        return ctx.reply(`🎀 No encontré un pack llamado *${packName}*.`);
      }

      const stream = await downloadContentFromMessage(stkMsg, "sticker");
      const buf = await streamToBuffer(stream);
      const b64 = buf.toString("base64");
      const before = pack.stickers.length;
      pack.stickers = pack.stickers.filter((s) => s.dataBase64 !== b64);

      if (pack.stickers.length === before) {
        return ctx.reply(`🎀 Ese sticker no está en *${pack.name}*.`);
      }

      saveUserPack(userKey, pack);
      return ctx.reply(
        `🗑️ Sticker eliminado de *${pack.name}* (${pack.stickers.length} restantes).`
      );
    }

    const removed = deleteUserPack(userKey, packName);
    if (!removed) {
      return ctx.reply(`🎀 No encontré un pack llamado *${packName}*.`);
    }

    return ctx.reply(`🗑️ Pack *${removed.name}* eliminado.`);
  }
};
