import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";
import { findPackByNameOrCode } from "#stickers";

export default {
  command: ["getpack", "stickerpack", "pack"],
  description: "Descarga y envía un paquete de stickers.",
  example: "getpack Mi Pack",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = ctx;
    const query = (text || "").trim();
    if (!query) {
      return ctx.reply(`🎀 Indica el nombre o código: *${usedPrefix}getpack Paquete*.`);
    }

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const pack = findPackByNameOrCode(userKey, query);
    if (!pack || !pack.stickers.length) {
      return ctx.reply(`🎀 Paquete no encontrado o vacío.`);
    }

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const botName = settings?.name || "Arlette-Bot";
    const publisher = dbUser?.stickerAuthor || dbUser?.pushName || botName;
    const buffers = pack.stickers.map((s) => Buffer.from(s.dataBase64, "base64"));

    await sock.sendMessage(
      chat,
      {
        stickerPack: {
          name: pack.name,
          publisher,
          description: pack.description || `Pack creado por ${botName}`,
          cover: buffers[0],
          stickers: pack.stickers.map((s, idx) => ({
            data: buffers[idx],
            emojis: s.emojis?.length ? s.emojis : ["🎀"]
          }))
        }
      },
      { quoted: msg }
    );
  }
};
