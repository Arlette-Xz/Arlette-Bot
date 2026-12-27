import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, saveUserPack } from "#stickers";

export default {
  command: ["setpackprivate", "setpackpriv", "packprivate"],
  description: "Establecer un paquete de stickers como privado.",
  example: "packprivate Mi Pack",
  async execute(ctx: any) {
    const { client: sock, chat, msg, cmdName, text, prefix: usedPrefix } = ctx;
    const cmd = String(cmdName || "packprivate").toLowerCase();

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const input = (text || "").trim();
    if (!input) {
      return ctx.reply(`🎀 Indica el paquete o código. Ej: *${usedPrefix}${cmd} Mi Pack*`);
    }

    const pack = findPackByNameOrCode(userKey, input);
    if (!pack) return ctx.reply(`🎀 No encontré *${input}*.`);

    pack.isPrivate = true;
    saveUserPack(userKey, pack);
    return ctx.reply(`🔒 *${pack.name}* ahora es privado.`);
  }
};
