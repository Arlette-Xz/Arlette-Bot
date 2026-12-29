import type { Command } from "#context";
import { db } from "#db";
import { displayName, ensureGachaCatalog, formatRemaining, quotedMessageId } from "#gacha";

const command: Command = {
  command: ["claim", "reclamar", "c"],
  description: "Reclama el personaje de una tirada respondiendo a ella.",
  example: "responde a la tirada con .claim",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const rollId = quotedMessageId(ctx.msg);
    if (!rollId) {
      await ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ *𝗥esponde* al mensaje de la tirada con *${ctx.prefix}claim*.`);
      return;
    }
    let result;
    try {
      result = db.claimGachaRoll(ctx.chat, rollId, ctx.senderJid, Date.now());
    } catch {
      await ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No se pudo guardar el reclamo. Intenta de nuevo.");
      return;
    }
    if (result.status === "missing") {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Ese mensaje no tiene una tirada válida para reclamar.");
      return;
    }
    if (result.status === "storage_error") {
      await ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ La base de datos no pudo registrar el reclamo. Intenta otra vez.");
      return;
    }
    if (result.status === "expired") {
      await ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ Se acabó el tiempo para reclamar a *${result.name}*.`);
      return;
    }
    if (result.status === "reserved") {
      await ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *${result.name}* está protegido por *${displayName(result.ownerId || "", "quien tiró")}* durante *${formatRemaining(result.remaining || 0)}*.`);
      return;
    }
    if (result.status === "claimed") {
      await ctx.reply(result.ownerId
        ? `ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *${result.name}* ya pertenece a *${displayName(result.ownerId)}*.`
        : `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ *${result.name}* acaba de ser reclamado por otra persona.`);
      return;
    }
    const custom = db.getGachaClaimMessage(ctx.senderJid);
    const message = custom ? custom.replaceAll("€user", displayName(ctx.senderJid)).replaceAll("€character", result.name || "personaje") : `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ *${result.name}* ahora forma parte de tu colección.`;
    await ctx.reply(message);
  }
};

export default command;
