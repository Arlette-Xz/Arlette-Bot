import { db } from "#db";
import { formatCoins, parseAmount, title } from "../../client/economy.ts";

export default {
  command: ["withdraw", "with", "retirar"],
  description: "Retira Sweets de tu banco a tu cartera.",
  example: "withdraw all",
  async execute(ctx: Context) {
    const bank = db.getBank(ctx.chat, ctx.senderJid);
    const amount = parseAmount(ctx.args[0], bank, true);
    if (!amount) return ctx.reply(`🎀 Indica una cantidad válida o escribe *all*.\n> Ejemplo: *${ctx.prefix}withdraw 250*`);
    if (bank < amount) return ctx.reply("🏦 No tienes suficientes Sweets en el banco.");

    db.setBank(ctx.chat, ctx.senderJid, bank - amount);
    db.addCoin(ctx.chat, ctx.senderJid, amount);
    return ctx.reply(`${title("Retiro")}\n\n💌 Retiraste *${formatCoins(amount)} Sweets* a tu cartera.`);
  }
};
