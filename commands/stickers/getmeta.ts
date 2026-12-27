import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";
import { findPackByNameOrCode, webpToPngCover } from "#stickers";

export default {
  command: ["getpack", "stickerpack", "pack"],
  description: "Descarga y envía un paquete de stickers.",
  example: "getpack Mi Pack",
  async execute(melody: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = melody;
    const query = (text || "").trim();
    if (!query) {
      return melody.reply(`🎀 Indica el nombre o código: *${usedPrefix}getpack Paquete*.`);
    }

    const senderCandidate =
      melody.senderJid || melody.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const pack = findPackByNameOrCode(userKey, query);
    if (!pack || !pack.stickers.length) {
      return melody.reply(`🎀 Paquete no encontrado o vacío.`);
    }

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const botName = settings?.name || "Arlette-Bot";
    const publisher = dbUser?.stickerAuthor || dbUser?.pushName || botName;
    const buffers = pack.stickers
      .map((s) => Buffer.from(s.dataBase64, "base64"))
      .filter((b) => b.length > 0);

    if (!buffers.length) {
      return melody.reply(`🎀 El paquete *${pack.name}* no tiene stickers válidos.`);
    }

    try {
      const coverPng = await webpToPngCover(buffers[0]);

      await sock.sendMessage(
        chat,
        {
          stickerPack: {
            name: pack.name,
            publisher,
            description: pack.description || `Pack creado por ${botName}`,
            cover: coverPng,
            stickers: buffers.slice(0, 60).map((buf, idx) => ({
              data: buf,
              emojis: pack.stickers[idx]?.emojis?.length ? pack.stickers[idx].emojis : ["🎀"]
            }))
          }
        },
        { quoted: msg }
      );
    } catch (err) {
      console.error("Error en getpack:", err);
      return melody.reply("🎀 No pude enviar el paquete de stickers.");
    }
  }
};
