import { db } from "#db";
import { formatCoins, remainingTime, title } from "../../client/economy.ts";

const COOLDOWN = 60 * 60 * 1000;

export default {
  command: ["slut"],
  description: "Haz un encargo nocturno ficticio y gana una propina.",
  example: "slut",
  async execute(ctx: Context) {
    const now = Date.now();
    const usedAt = db.getEconomyCooldown(ctx.chat, ctx.senderJid, "slut");
    if (now - usedAt < COOLDOWN) {
      return ctx.reply(`🌙 Ya terminaste tu turno.\n> Descansa *${remainingTime(COOLDOWN - (now - usedAt))}* y vuelve luego.`);
    }

    const reward = 200 + Math.floor(Math.random() * 401);
    db.setEconomyCooldown(ctx.chat, ctx.senderJid, "slut", now);
    db.addCoin(ctx.chat, ctx.senderJid, reward);
    return ctx.reply(`${title("Encargo nocturno")}\n\n🌙 Terminaste un encargo y recibiste *${formatCoins(reward)} Sweets* de propina.`);
  }
};
