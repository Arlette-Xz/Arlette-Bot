import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, saveUserPack } from "#stickers";

export default {
  command: ["setstickerpackdesc", "setpackdesc", "packdesc"],
  description: "Establece la descripción de un paquete de stickers.",
  example: "packdesc Mi Pack | Descripción del pack",
  async execute(ctx: any) {
    const { client: sock, chat, msg, cmdName, text, prefix: usedPrefix } = ctx;
    const cmd = String(cmdName || "packdesc").toLowerCase();

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const input = (text || "").trim();
    if (!input || !input.includes("|")) {
      return ctx.reply(`🎀 Usa: *${usedPrefix}${cmd} Paquete | Descripción*`);
    }

    const sep = input.indexOf("|");
    const targetName = input.slice(0, sep).trim();
    const desc = input.slice(sep + 1).trim();

    if (!targetName) {
      return ctx.reply(`🎀 Indica el nombre o código del paquete antes de *|*.`);
    }

    const pack = findPackByNameOrCode(userKey, targetName);
    if (!pack) return ctx.reply(`🎀 No encontré *${targetName}*.`);

    pack.description = desc;
    saveUserPack(userKey, pack);
    return ctx.reply(`🌸 Descripción actualizada en *${pack.name}*.`);
  }
};
