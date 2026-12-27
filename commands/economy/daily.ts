import { db } from "#db";
import { formatCoins, remainingTime, title } from "../../client/economy.ts";

const COOLDOWN = 24 * 60 * 60 * 1000;

export default {
  command: ["daily"],
  description: "Reclama tu recompensa diaria de Sweets.",
  example: "daily",
  async execute(ctx: Context) {
    const now = Date.now();
    const usedAt = db.getEconomyCooldown(ctx.chat, ctx.senderJid, "daily");
    if (now - usedAt < COOLDOWN) {
      return ctx.reply(`🎀 Ya reclamaste tu recompensa.\n> Vuelve en *${remainingTime(COOLDOWN - (now - usedAt))}*.`);
    }

    const reward = 500 + Math.floor(Math.random() * 501);
    db.setEconomyCooldown(ctx.chat, ctx.senderJid, "daily", now);
    db.addCoin(ctx.chat, ctx.senderJid, reward);
    return ctx.reply(`${title("Recompensa diaria")}\n\n🎁 Recibiste *${formatCoins(reward)} Sweets*. ¡Nos vemos mañana!`);
  }
};
