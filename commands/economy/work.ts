import { db } from "#db";
import { formatCoins, remainingTime, title } from "../../client/economy.ts";

const COOLDOWN = 60 * 60 * 1000;

const JOBS = [
  "Preparaste una deliciosa merienda para el grupo",
  "Ayudaste a Anya con una misión secreta",
  "Ordenaste la cafetería antes de que llegaran todos",
  "Encontraste un encargo perdido en el tablón"
];

export default {
  command: ["work", "w"],
  description: "Completa un trabajo y recibe Sweets como pago.",
  example: "work",
  async execute(ctx: Context) {
    const now = Date.now();
    const usedAt = db.getEconomyCooldown(ctx.chat, ctx.senderJid, "work");
    if (now - usedAt < COOLDOWN) {
      return ctx.reply(`🩰 Ya terminaste tu turno.\n> Podrás trabajar de nuevo en *${remainingTime(COOLDOWN - (now - usedAt))}*.`);
    }

    const reward = 150 + Math.floor(Math.random() * 351);
    const job = JOBS[Math.floor(Math.random() * JOBS.length)];
    db.setEconomyCooldown(ctx.chat, ctx.senderJid, "work", now);
    db.addCoin(ctx.chat, ctx.senderJid, reward);
    return ctx.reply(
      `${title("Trabajo terminado")}\n\n` +
        `🩰 ${job}.\n` +
        `> Recibiste *${formatCoins(reward)} Sweets*.`
    );
  }
};
