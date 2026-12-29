import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["votetop", "gvt", "topvotos"],
  description: "Muestra los personajes más valiosos de este grupo.",
  example: "votetop",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    const top = db.getGachaValueTop(ctx.chat, 10);
    if (!top.length) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Aún no hay personajes en el ranking. Reclama uno y recibe votos.");
      return;
    }
    await ctx.reply(`ᗜᗜ ׂ₎🎴ິㅤ࣭ㅤׄㅤ 𝗚𝗮𝗰𝗵𝗮 · 𝗥𝗮𝗻𝗸𝗶𝗻𝗴\n\n${top.map((row, index) => `> ${index + 1}. *${row.name}* · ${row.value.toLocaleString()}`).join("\n")}`);
  }
};

export default command;
