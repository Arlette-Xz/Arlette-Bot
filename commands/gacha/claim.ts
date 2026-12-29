import type { Command } from "#context";
import { db } from "#db";
import { displayName, ensureGachaCatalog, formatRemaining, quotedMessageId } from "#gacha";

const command: Command = {
  command: ["claim", "reclamar", "c"],
  description: "Reclama el personaje de una tirada respondiendo a ella.",
  example: "responde a la tirada con .claim",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ꕥ El gacha funciona en grupos.");
      return;
    }
    ensureGachaCatalog();
    const rollId = quotedMessageId(ctx.msg);
    if (!rollId) {
      await ctx.reply(`❀ Responde al mensaje de una tirada con *${ctx.prefix}claim* para reclamar.`);
      return;
    }
    let result;
    try {
      result = db.claimGachaRoll(ctx.chat, rollId, ctx.senderJid, Date.now());
    } catch {
      await ctx.reply("ꕥ No se pudo completar el reclamo por un error de almacenamiento. Intenta de nuevo.");
      return;
    }
    if (result.status === "missing") {
      await ctx.reply("ꕥ No encontré una tirada válida en ese mensaje.");
      return;
    }
    if (result.status === "storage_error") {
      await ctx.reply("ꕥ La base de datos no dejó guardar el reclamo; intenta de nuevo.");
      return;
    }
    if (result.status === "expired") {
      await ctx.reply(`ꕥ La oportunidad de reclamar a *${result.name}* ya expiró.`);
      return;
    }
    if (result.status === "reserved") {
      await ctx.reply(`ꕥ *${result.name}* está protegido por *${displayName(result.ownerId || "", "quien tiró")}* durante ${formatRemaining(result.remaining || 0)}.`);
      return;
    }
    if (result.status === "claimed") {
      await ctx.reply(result.ownerId
        ? `ꕥ *${result.name}* ya pertenece a *${displayName(result.ownerId)}*.`
        : `ꕥ *${result.name}* acaba de ser reclamada por otra persona. Sigue intentando.`);
      return;
    }
    await ctx.reply(`❀ *${result.name}* ya es parte de tu colección. ¡Buen claim!`);
  }
};

export default command;
