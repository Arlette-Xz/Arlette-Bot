import { db } from "#db";
import { formatCoins, parseAmount, title } from "../../client/economy.ts";

export default {
  command: ["deposit", "dep", "depositar", "d"],
  description: "Guarda Sweets en tu banco para mantenerlos separados de tu cartera.",
  example: "deposit all",
  async execute(ctx: Context) {
    const wallet = db.getCoin(ctx.chat, ctx.senderJid);
    const amount = parseAmount(ctx.args[0], wallet, true);
    if (!amount) return ctx.reply(`🎀 Indica una cantidad válida o escribe *all*.\n> Ejemplo: *${ctx.prefix}deposit 250*`);
    if (wallet < amount) return ctx.reply("🍰 No tienes suficientes Sweets en tu cartera.");

    db.setCoin(ctx.chat, ctx.senderJid, wallet - amount);
    db.setBank(ctx.chat, ctx.senderJid, db.getBank(ctx.chat, ctx.senderJid) + amount);
    return ctx.reply(`${title("Depósito")}\n\n🏦 Guardaste *${formatCoins(amount)} Sweets* en el banco.`);
  }
};
