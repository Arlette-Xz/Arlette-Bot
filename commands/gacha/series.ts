import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["gseries", "gserieslist", "serielist"],
  description: "Lista series y personajes del catálogo gacha.",
  example: "gseries 1",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const page = Math.max(1, Number.parseInt(ctx.args[0] || "1", 10) || 1);
    const perPage = 20;
    const rows = db.getGachaSeries("", perPage, (page - 1) * perPage);
    if (!rows.length) {
      await ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No hay series en el catálogo.");
      return;
    }
    const entries = rows.map((row) => `> *${row.series}* · ${row.total} personajes`);
    await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ 𝗦𝗲𝗿𝗶𝗲𝘀 𝗱𝗲𝗹 𝗴𝗮𝗰𝗵𝗮\n\n${entries.join("\n")}\n\n> Página *${page}* · busca con ${ctx.prefix}gsearch <serie>`);
  }
};

export default command;
