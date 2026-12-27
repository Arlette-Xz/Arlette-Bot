import { db } from "#db";
import { formatCoins, parseAmount, resolveEconomyTarget, title } from "../../client/economy.ts";

export default {
  command: ["givecoins", "pay", "coinsgive"],
  description: "Transfiere Sweets de tu cartera a otra persona del grupo.",
  example: "givecoins @usuario 100",
  async execute(ctx: Context) {
    const target = await resolveEconomyTarget(ctx, ctx.args[0]);
    if (!target) return ctx.reply("🎀 Menciona a quién quieres enviar Sweets.");
    if (target.id === ctx.senderJid) return ctx.reply("🎀 No puedes enviarte Sweets a ti mism@.");

    const wallet = db.getCoin(ctx.chat, ctx.senderJid);
    const amount = parseAmount(ctx.args[1], wallet);
    if (!amount) return ctx.reply(`🎀 Indica una cantidad válida.\n> Ejemplo: *${ctx.prefix}givecoins @usuario 100*`);
    if (wallet < amount) return ctx.reply("🍰 No tienes suficientes Sweets en tu cartera.");

    db.addCoin(ctx.chat, ctx.senderJid, -amount);
    db.addCoin(ctx.chat, target.id, amount);
    return ctx.reply(
      `${title("Transferencia")}\n\n` +
        `💌 Enviaste *${formatCoins(amount)} Sweets* a *${target.name}*.\n` +
        `> Saldo disponible: *${formatCoins(wallet - amount)}*`
    );
  }
};
