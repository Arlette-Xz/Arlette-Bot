import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["gsearch", "serieinfo", "gserieinfo"],
  description: "Busca una serie y muestra algunos personajes.",
  example: "gsearch Blue Archive",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const query = ctx.args.join(" ").trim();
    if (!query) {
      await ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ *𝗜ndica* el nombre de una serie. Ejemplo: *${ctx.prefix}gsearch Blue Archive*`);
      return;
    }
    const series = db.getGachaSeries(query, 5, 0);
    if (!series.length) {
      await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No encontré una serie parecida a *${query}*.`);
      return;
    }
    const picked = series[0];
    const characters = db.getGachaSeriesCharacters(picked.series, ctx.chat, 12);
    await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ 𝗦𝗲𝗿𝗶𝗲 · *${picked.series}*\n✦ Personajes » *${picked.total}*\n\n${characters.map((character, index) => `> ${index + 1}. *${character.name}* · ${character.value.toLocaleString()}`).join("\n")}`);
  }
};

export default command;
