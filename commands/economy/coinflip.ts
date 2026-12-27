import { db } from "#db";
import { formatCoins, parseAmount, title } from "../../client/economy.ts";

export default {
  command: ["coinflip", "flip", "cf"],
  description: "Apuesta Sweets a cara o cruz.",
  example: "coinflip 100 cara",
  async execute(ctx: Context) {
    const wager = parseAmount(ctx.args[0], db.getCoin(ctx.chat, ctx.senderJid));
    if (!wager) return ctx.reply(`🎀 Indica una apuesta válida.\n> Ejemplo: *${ctx.prefix}coinflip 100 cara*`);
    const choice = String(ctx.args[1] || "").toLowerCase();
    if (!["cara", "cruz"].includes(choice)) return ctx.reply("🎀 Elige *cara* o *cruz*.");

    const result = Math.random() < 0.5 ? "cara" : "cruz";
    const won = result === choice;
    db.addCoin(ctx.chat, ctx.senderJid, won ? wager : -wager);
    return ctx.reply(
      `${title("Cara o cruz")}\n\n` +
        `🪙 Salió *${result}*.\n` +
        (won
          ? `> ¡Ganaste *${formatCoins(wager)} Sweets*!`
          : `> Perdiste *${formatCoins(wager)} Sweets*. ¡Suerte en la próxima!`)
    );
  }
};
