import { db } from "#db";
import { formatCoins, remainingTime, resolveEconomyTarget, title } from "../../client/economy.ts";

const COOLDOWN = 2 * 60 * 60 * 1000;

export default {
  command: ["steal", "robar", "rob"],
  description: "Intenta quitar una pequeña cantidad de Sweets a otra persona; podrías pagar una multa.",
  example: "steal @usuario",
  async execute(ctx: Context) {
    const target = await resolveEconomyTarget(ctx, ctx.args[0]);
    if (!target) return ctx.reply("🎀 Menciona a quién quieres intentar robar.");
    if (target.id === ctx.senderJid) return ctx.reply("🎀 No puedes robarte a ti mism@.");

    const now = Date.now();
    const usedAt = db.getEconomyCooldown(ctx.chat, ctx.senderJid, "steal");
    if (now - usedAt < COOLDOWN) {
      return ctx.reply(`🚨 Espera *${remainingTime(COOLDOWN - (now - usedAt))}* antes de volver a intentarlo.`);
    }

    const victimBalance = db.getCoin(ctx.chat, target.id);
    if (victimBalance < 20) return ctx.reply(`🍰 *${target.name}* no tiene suficientes Sweets para intentar el robo.`);
    db.setEconomyCooldown(ctx.chat, ctx.senderJid, "steal", now);

    if (Math.random() < 0.45) {
      const amount = Math.max(1, Math.min(victimBalance, Math.floor(victimBalance * (0.1 + Math.random() * 0.2))));
      db.addCoin(ctx.chat, target.id, -amount);
      db.addCoin(ctx.chat, ctx.senderJid, amount);
      return ctx.reply(
        `${title("Robo exitoso")}\n\n` +
          `🕵️ Te llevaste *${formatCoins(amount)} Sweets* de *${target.name}* sin que te vieran.`
      );
    }

    const fine = Math.min(db.getCoin(ctx.chat, ctx.senderJid), 50);
    db.addCoin(ctx.chat, ctx.senderJid, -fine);
    return ctx.reply(
      `${title("Te descubrieron")}\n\n` +
        `🚨 Falló el intento contra *${target.name}* y pagaste *${formatCoins(fine)} Sweets* de multa.`
    );
  }
};
