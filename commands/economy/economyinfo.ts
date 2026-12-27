import { db } from "#db";
import { formatCoins, title } from "../../client/economy.ts";

export default {
  command: ["economyinfo", "einfo"],
  description: "Consulta la actividad y el dinero total de la economía del grupo.",
  example: "economyinfo",
  execute(ctx: Context) {
    const info = db.getEconomyInfo(ctx.chat);
    const wallet = db.getCoin(ctx.chat, ctx.senderJid);
    const bank = db.getBank(ctx.chat, ctx.senderJid);
    return ctx.reply(
      `${title("Economía del grupo")}\n\n` +
        `🌸 Participantes registrados: *${info.users.toLocaleString("es-MX")}*\n` +
        `🍰 Sweets en carteras: *${formatCoins(info.wallet)}*\n` +
        `🏦 Sweets en bancos: *${formatCoins(info.bank)}*\n` +
        `💎 Total en circulación: *${formatCoins(info.wallet + info.bank)}*\n\n` +
        `> Tu saldo: *${formatCoins(wallet + bank)} Sweets*`
    );
  }
};
