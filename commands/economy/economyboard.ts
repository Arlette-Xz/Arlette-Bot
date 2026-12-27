import { db } from "#db";
import { formatCoins, title } from "../../client/economy.ts";

export default {
  command: ["economyboard", "eboard", "baltop"],
  description: "Muestra el ranking de Sweets del grupo.",
  example: "economyboard 2",
  execute(ctx: Context) {
    const page = Number(ctx.args[0] || 1);
    if (!Number.isInteger(page) || page < 1 || page > 100) {
      return ctx.reply("🎀 Indica una página entre 1 y 100.");
    }

    const rows = db.getEconomyBoard(ctx.chat, 10, (page - 1) * 10);
    if (!rows.length) return ctx.reply("🍰 Aún no hay saldos en el ranking.");

    const lines = rows.map((row, index) => {
      const rank = (page - 1) * 10 + index + 1;
      const name = row.pushName && row.pushName !== "Usuario" ? row.pushName : row.userId.split("@")[0];
      return `${rank}. *${name}*\n> 💎 ${formatCoins(row.total)} Sweets`;
    });

    return ctx.reply(`${title(`Ranking · página ${page}`)}\n\n${lines.join("\n\n")}`);
  }
};
