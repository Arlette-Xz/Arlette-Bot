import { db } from "#db";
import { formatCoins, remainingTime, title } from "../../client/economy.ts";

const COOLDOWN = 30 * 60 * 1000;

export default {
  command: ["crime"],
  description: "Intenta un golpe arriesgado para ganar Sweets; también podrías pagar una multa.",
  example: "crime",
  async execute(ctx: Context) {
    const now = Date.now();
    const usedAt = db.getEconomyCooldown(ctx.chat, ctx.senderJid, "crime");
    if (now - usedAt < COOLDOWN) {
      return ctx.reply(`🚨 Necesitas esperar *${remainingTime(COOLDOWN - (now - usedAt))}* antes de volver a intentarlo.`);
    }

    const won = Math.random() < 0.6;
    const amount = won
      ? 150 + Math.floor(Math.random() * 351)
      : Math.min(db.getCoin(ctx.chat, ctx.senderJid), 50 + Math.floor(Math.random() * 151));
    db.setEconomyCooldown(ctx.chat, ctx.senderJid, "crime", now);
    db.addCoin(ctx.chat, ctx.senderJid, won ? amount : -amount);
    return ctx.reply(
      `${title("Golpe")}\n\n` +
        (won
          ? `🕶️ El plan salió bien y escapaste con *${formatCoins(amount)} Sweets*.`
          : `🚓 Te atraparon y pagaste una multa de *${formatCoins(amount)} Sweets*.`)
    );
  }
};
