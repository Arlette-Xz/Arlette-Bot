import { downloadContentFromMessage } from "baileys";
import { unwrapMessage, UserJid, isLidUser, normalizeNumber } from "#helper";
import { getUserPacksMap, normalizePackKey, saveUserPack } from "#stickers";

const MAX_STICKERS_PER_PACK = 60;

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  command: ["addspack", "addpack"],
  description: "Crea un pack propio o agrega un sticker citado a uno de tus packs.",
  example: "addspack Anime",
  async execute(ctx: any) {
    const { client: sock, chat, msg, text, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;
    const stkMsg = quotedRaw?.stickerMessage;

    const packName = (text || "").trim();
    if (!packName) {
      return ctx.reply(
        `🎀 Escribe el nombre de tu pack.\n` +
        `> Crear pack: *${usedPrefix}addspack Nombre del Pack*\n` +
        `> Agregar sticker: responde a un sticker con *${usedPrefix}addspack Nombre del Pack*`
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

    const key = normalizePackKey(packName);
    const packsMap = getUserPacksMap(userKey);
    const existing = packsMap.get(key);

    const pack = existing || {
      packKey: key,
      name: packName,
      stickers: [],
      updatedAt: Date.now()
    };

    if (!stkMsg) {
      if (!existing) {
        saveUserPack(userKey, pack);
        return ctx.reply(
          `🌸 Pack *${pack.name}* creado.\n` +
          `> Responde a un sticker con *${usedPrefix}addspack ${pack.name}* para agregarlo.`
        );
      }
      return ctx.reply(
        `🎀 El pack *${pack.name}* ya existe (${pack.stickers.length}/${MAX_STICKERS_PER_PACK} stickers).\n` +
        `> Responde a un sticker con *${usedPrefix}addspack ${pack.name}* para añadir otro.`
      );
    }

    if (pack.stickers.length >= MAX_STICKERS_PER_PACK) {
      return ctx.reply(`🎀 El pack *${pack.name}* ya alcanzó el máximo de ${MAX_STICKERS_PER_PACK} stickers.`);
    }

    try {
      const stream = await downloadContentFromMessage(stkMsg, "sticker");
      const buf = await streamToBuffer(stream);
      const b64 = buf.toString("base64");

      if (pack.stickers.some((s) => s.dataBase64 === b64)) {
        return ctx.reply(`🎀 Ese sticker ya está dentro de *${pack.name}*.`);
      }

      pack.stickers.push({
        dataBase64: b64,
        emojis: ["🎀"]
      });
      saveUserPack(userKey, pack);

      return ctx.reply(
        `🌸 Sticker agregado a *${pack.name}* (${pack.stickers.length}/${MAX_STICKERS_PER_PACK}).`
      );
    } catch (err) {
      console.error("Error en addspack:", err);
      return ctx.reply("🎀 No pude guardar ese sticker en el pack.");
    }
  }
};
