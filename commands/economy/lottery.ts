import { db } from "#db";
import { normalizeNumber } from "#helper";
import { formatCoins, parseAmount, title } from "../../client/economy.ts";

export default {
  command: ["lottery", "loteria"],
  description: "Consulta el bote, compra un boleto o sortea el premio (solo admins).",
  example: "lottery 100",
  async execute(ctx: Context) {
    const lottery = db.getLottery(ctx.chat);
    const action = String(ctx.args[0] || "").toLowerCase();

    if (["draw", "sortear"].includes(action)) {
      let isGroupAdmin = ctx.isAdmin || ctx.isOwner;
      if (!isGroupAdmin) {
        try {
          const metadata = await ctx.client.groupMetadata(ctx.chat);
          isGroupAdmin = metadata.participants.some((participant: any) => {
            const participantId = participant.phoneNumber || participant.id || "";
            return (
              participant.id === ctx.senderJid ||
              participant.lid === ctx.user.lid ||
              normalizeNumber(participantId) === normalizeNumber(ctx.senderJid)
            ) && Boolean(participant.admin);
          });
        } catch {
          return ctx.reply("🎀 No pude verificar los permisos del grupo; inténtalo de nuevo.");
        }
      }
      if (!isGroupAdmin) return ctx.reply("🎀 Solo los administradores pueden sortear la lotería.");
      if (lottery.tickets.length < 2) return ctx.reply("🎟️ Se necesitan al menos dos boletos para hacer el sorteo.");
      const totalWeight = lottery.tickets.reduce((sum, ticket) => sum + ticket.amount, 0);
      let selection = Math.random() * totalWeight;
      let winner = lottery.tickets[lottery.tickets.length - 1];
      for (const ticket of lottery.tickets) {
        selection -= ticket.amount;
        if (selection < 0) {
          winner = ticket;
          break;
        }
      }
      const winnerName = db.getUser(winner.userId).pushName || "Usuario";
      db.addCoin(ctx.chat, winner.userId, lottery.pot);
      db.setLottery(ctx.chat, 0, []);
      return ctx.reply(
        `${title("Sorteo")}\n\n` +
          `🎉 ¡*${winnerName}* ganó la lotería!\n` +
          `> 🏆 Premio: *${formatCoins(lottery.pot)} Sweets*`
      );
    }

    if (action) {
      const amount = parseAmount(action, db.getCoin(ctx.chat, ctx.senderJid));
      if (!amount || amount < 10) return ctx.reply(`🎟️ El boleto cuesta al menos 10 Sweets.\n> Ejemplo: *${ctx.prefix}lottery 100*`);
      if (lottery.tickets.length >= 1000) return ctx.reply("🎟️ Ya se alcanzó el límite de boletos para este sorteo.");
      const wallet = db.getCoin(ctx.chat, ctx.senderJid);
      if (wallet < amount) return ctx.reply("🍰 No tienes suficientes Sweets para ese boleto.");
      db.addCoin(ctx.chat, ctx.senderJid, -amount);
      db.setLottery(ctx.chat, lottery.pot + amount, [...lottery.tickets, { userId: ctx.senderJid, amount }]);
      return ctx.reply(
        `${title("Boleto de lotería")}\n\n` +
          `🎟️ Aportaste *${formatCoins(amount)} Sweets* al bote.\n` +
          `> Bote actual: *${formatCoins(lottery.pot + amount)} Sweets*`
      );
    }

    return ctx.reply(
      `${title("Lotería del grupo")}\n\n` +
        `🎟️ Boletos: *${lottery.tickets.length}*\n` +
        `🏆 Bote: *${formatCoins(lottery.pot)} Sweets*\n\n` +
        `> Compra boleto: *${ctx.prefix}lottery 100*\n` +
        `> Sorteo (admin): *${ctx.prefix}lottery sortear*`
    );
  }
};
