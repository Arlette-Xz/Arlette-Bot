import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["gtop", "gachatop", "topwaifus", "wtop"],
  description: "Muestra los personajes con mayor valor de este grupo.",
  example: "gtop",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const top = db.getGachaTop(ctx.chat, 10);
    if (!top.length) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Aún no hay personajes reclamados en este grupo. Usa *rw* para iniciar el gacha.");
      return;
    }
    const rows = top.map((item, index) => `> ${index + 1}. *${item.name}* · ${item.value.toLocaleString()}${item.ownerId ? ` · ${item.ownerId.split("@")[0]}` : ""}`);
    await ctx.reply(`ᗜᗜ ׂ₎🎴ິㅤ࣭ㅤׄㅤ 𝗚𝗮𝗰𝗵𝗮 · 𝗧𝗼𝗽 𝗱𝗲𝗹 𝗴𝗿𝘂𝗽𝗼\n\n${rows.join("\n")}`);
  }
};

export default command;
