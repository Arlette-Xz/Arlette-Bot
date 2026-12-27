import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, saveUserPack } from "#stickers";

export default {
  command: ["packunfavourite", "unsetpackfav", "packunfav"],
  description: "Elimina un paquete de stickers de favoritos.",
  example: "packunfav ABC123",
  async execute(ctx: any) {
    const { client: sock, chat, msg, cmdName, text, prefix: usedPrefix } = ctx;
    const cmd = String(cmdName || "packunfav").toLowerCase();

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const input = (text || "").trim();
    if (!input) {
      return ctx.reply(`🎀 Indica el paquete o código. Ej: *${usedPrefix}${cmd} ABC123*`);
    }

    const pack = findPackByNameOrCode(userKey, input);
    if (!pack) return ctx.reply(`🎀 No encontré *${input}*.`);

    pack.favorite = false;
    saveUserPack(userKey, pack);
    return ctx.reply(`🎀 *${pack.name}* quitado de favoritos.`);
  }
};
