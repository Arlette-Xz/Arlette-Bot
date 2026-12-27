import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { findPackByNameOrCode, saveUserPack } from "#stickers";

export default {
  command: [
    "packfavourite", "setpackfav", "packfav",
    "packunfavourite", "unsetpackfav", "packunfav",
    "setpackprivate", "setpackpriv", "packprivate",
    "setpackpublic", "setpackpub", "packpublic",
    "setstickerpackdesc", "setpackdesc", "packdesc"
  ],
  description: "Configura favorito, privacidad o descripción de un paquete de stickers.",
  example: "packfav ABC123",
  async execute(ctx: any) {
    const { client: sock, chat, msg, cmdName, text, prefix: usedPrefix } = ctx;
    const cmd = String(cmdName || "").toLowerCase();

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

    if (["setstickerpackdesc", "setpackdesc", "packdesc"].includes(cmd)) {
      const sep = input.indexOf("|");
      if (sep === -1) {
        return ctx.reply(`🎀 Usa: *${usedPrefix}${cmd} Paquete | Descripción*`);
      }
      const targetName = input.slice(0, sep).trim();
      const desc = input.slice(sep + 1).trim();
      const pack = findPackByNameOrCode(userKey, targetName);
      if (!pack) return ctx.reply(`🎀 No encontré *${targetName}*.`);
      pack.description = desc;
      saveUserPack(userKey, pack);
      return ctx.reply(`🌸 Descripción actualizada en *${pack.name}*.`);
    }

    const pack = findPackByNameOrCode(userKey, input);
    if (!pack) return ctx.reply(`🎀 No encontré *${input}*.`);

    if (["packfavourite", "setpackfav", "packfav"].includes(cmd)) {
      pack.favorite = true;
      saveUserPack(userKey, pack);
      return ctx.reply(`⭐ *${pack.name}* marcado como favorito.`);
    }
    if (["packunfavourite", "unsetpackfav", "packunfav"].includes(cmd)) {
      pack.favorite = false;
      saveUserPack(userKey, pack);
      return ctx.reply(`🎀 *${pack.name}* quitado de favoritos.`);
    }
    if (["setpackprivate", "setpackpriv", "packprivate"].includes(cmd)) {
      pack.isPrivate = true;
      saveUserPack(userKey, pack);
      return ctx.reply(`🔒 *${pack.name}* ahora es privado.`);
    }
    if (["setpackpublic", "setpackpub", "packpublic"].includes(cmd)) {
      pack.isPrivate = false;
      saveUserPack(userKey, pack);
      return ctx.reply(`🌐 *${pack.name}* ahora es público.`);
    }
  }
};
