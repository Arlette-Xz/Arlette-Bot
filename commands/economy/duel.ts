import { db } from "#db";
import { formatCoins, parseAmount, resolveEconomyTarget, remainingTime, title } from "../../client/economy.ts";

const CHALLENGE_TTL = 5 * 60 * 1000;
const pendingDuels: Array<{
  groupId: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
  expiresAt: number;
}> = ((globalThis as any).__arletteEconomyDuels ??= []);

export default {
  command: ["duel", "duelo"],
  description: "Reta a alguien a un duelo de dados; la otra persona debe aceptar con .duel.",
  example: "duel @usuario 100",
  async execute(ctx: Context) {
    const now = Date.now();
    for (let i = pendingDuels.length - 1; i >= 0; i--) {
      if (pendingDuels[i].expiresAt <= now) pendingDuels.splice(i, 1);
    }

    if (!ctx.args.length) {
      const index = pendingDuels.findIndex((duel) => duel.groupId === ctx.chat && duel.toId === ctx.senderJid);
      if (index < 0) return ctx.reply("🎲 No tienes un reto pendiente para aceptar.");
      const duel = pendingDuels[index];
      const opponentBalance = db.getCoin(ctx.chat, ctx.senderJid);
      if (opponentBalance < duel.amount) {
        pendingDuels.splice(index, 1);
        return ctx.reply(`🍰 No tienes los *${formatCoins(duel.amount)} Sweets* necesarios; el reto fue cancelado.`);
      }
      if (db.getCoin(ctx.chat, duel.fromId) < duel.amount) {
        pendingDuels.splice(index, 1);
        return ctx.reply(`🎲 *${duel.fromName}* ya no tiene los Sweets necesarios; el reto fue cancelado.`);
      }

      pendingDuels.splice(index, 1);
      const senderWins = Math.random() < 0.5;
      const winnerName = senderWins ? duel.fromName : ctx.user.pushName || "Usuario";
      db.addCoin(ctx.chat, senderWins ? duel.fromId : ctx.senderJid, duel.amount);
      db.addCoin(ctx.chat, senderWins ? ctx.senderJid : duel.fromId, -duel.amount);
      return ctx.reply(
        `${title("Duelo de dados")}\n\n` +
          `🎲 *${duel.fromName}* y *${ctx.user.pushName || "Usuario"}* lanzaron sus dados.\n` +
          `> 🏆 Ganó *${winnerName}* y se lleva *${formatCoins(duel.amount)} Sweets*.`
      );
    }

    const target = await resolveEconomyTarget(ctx, ctx.args[0]);
    if (!target) return ctx.reply("🎀 Menciona a la persona que quieres retar.");
    if (target.id === ctx.senderJid) return ctx.reply("🎀 No puedes retarte a ti mism@.");

    const wager = parseAmount(ctx.args[1], db.getCoin(ctx.chat, ctx.senderJid));
    if (!wager) return ctx.reply(`🎀 Indica una apuesta válida.\n> Ejemplo: *${ctx.prefix}duel @usuario 100*`);
    if (db.getCoin(ctx.chat, target.id) < wager) {
      return ctx.reply(`🍰 *${target.name}* no tiene suficientes Sweets para cubrir esa apuesta.`);
    }

    const oldIndex = pendingDuels.findIndex((duel) => duel.groupId === ctx.chat && duel.fromId === ctx.senderJid);
    if (oldIndex >= 0) pendingDuels.splice(oldIndex, 1);
    pendingDuels.push({
      groupId: ctx.chat,
      fromId: ctx.senderJid,
      fromName: ctx.user.pushName || "Usuario",
      toId: target.id,
      toName: target.name,
      amount: wager,
      expiresAt: now + CHALLENGE_TTL
    });

    return ctx.reply(
      `${title("Reto enviado")}\n\n` +
        `🎲 Retaste a *${target.name}* por *${formatCoins(wager)} Sweets*.\n` +
        `> Para aceptar, debe escribir *${ctx.prefix}duel* en los próximos ${remainingTime(CHALLENGE_TTL)}.`
    );
  }
};
