import { db } from "#db";
import { formatCoins, parseAmount, title } from "../../client/economy.ts";

export default {
  command: ["roulette", "rt"],
  description: "Apuesta Sweets al rojo o al negro en la ruleta.",
  example: "roulette red 100",
  async execute(ctx: Context) {
    const color = String(ctx.args[0] || "").toLowerCase();
    if (!["red", "black", "rojo", "negro"].includes(color)) {
      return ctx.reply(`🎀 Elige *red* o *black*.\n> Ejemplo: *${ctx.prefix}roulette red 100*`);
    }

    const wager = parseAmount(ctx.args[1], db.getCoin(ctx.chat, ctx.senderJid));
    if (!wager) return ctx.reply("🎀 Indica una apuesta válida.");
    const result = Math.floor(Math.random() * 100);
    const resultColor = result < 48 ? "red" : result < 96 ? "black" : "green";
    const choice = color === "rojo" ? "red" : color === "negro" ? "black" : color;
    const won = choice === resultColor;
    db.addCoin(ctx.chat, ctx.senderJid, won ? wager : -wager);
    const label = resultColor === "red" ? "rojo" : resultColor === "black" ? "negro" : "verde";

    return ctx.reply(
      `${title("Ruleta")}\n\n` +
        `🎡 Salió el *${label}*.\n` +
        (won
          ? `> ¡Ganaste *${formatCoins(wager)} Sweets*!`
          : `> Perdiste *${formatCoins(wager)} Sweets*.`)
    );
  }
};
