import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, sendWebpStickerWithSound } from "#stickers";

export default {
  command: ["getsticker", "stickerget"],
  description: "Envía un sticker de un paquete, con su sonido si lo tiene.",
  example: "getsticker Mi Pack 1",
  async execute(ctx: any) {
    const { client: sock, chat, msg, text, prefix: usedPrefix } = ctx;
    const parts = (text || "").trim().split(/\s+/);
    if (parts.length < 2) {
      return ctx.reply(`🎀 Usa *${usedPrefix}getsticker Paquete número*.`);
    }

    const num = Number(parts.pop());
    const query = parts.join(" ");

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const pack = findPackByNameOrCode(userKey, query);
    if (!pack || !Number.isInteger(num) || num < 1 || num > pack.stickers.length) {
      return ctx.reply(`🎀 No encontré ese sticker en el paquete.`);
    }

    const entry = pack.stickers[num - 1];
    const stkBuf = Buffer.from(entry.dataBase64, "base64");
    if (entry.soundBase64) {
      await sendWebpStickerWithSound(sock, chat, stkBuf, Buffer.from(entry.soundBase64, "base64"), msg);
    } else {
      await sock.sendMessage(chat, { sticker: stkBuf }, { quoted: msg });
    }
  }
};
