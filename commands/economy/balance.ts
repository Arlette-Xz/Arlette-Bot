import { db } from "#db";
import { formatCoins, resolveEconomyTarget, title } from "../../client/economy.ts";

export default {
  command: ["balance", "bal", "coins"],
  description: "Consulta tus Sweets y ahorros del banco, o los de otra persona.",
  example: "balance @usuario",
  async execute(ctx: Context) {
    const target = await resolveEconomyTarget(ctx, ctx.args[0]);
    if (!target) return ctx.reply("🎀 Menciona a alguien o escribe su número.");

    const wallet = db.getCoin(ctx.chat, target.id);
    const bank = db.getBank(ctx.chat, target.id);
    return ctx.reply(
      `${title("Cartera")}\n\n` +
        `🌸 *${target.name}*\n` +
        `> 🍰 En cartera: *${formatCoins(wallet)} Sweets*\n` +
        `> 🏦 En el banco: *${formatCoins(bank)} Sweets*\n` +
        `> 💎 Patrimonio: *${formatCoins(wallet + bank)} Sweets*`
    );
  }
};
