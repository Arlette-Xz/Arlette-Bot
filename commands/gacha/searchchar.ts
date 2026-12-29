import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["gsearchchar", "personajebuscar", "buscarchar"],
  description: "Busca personajes por nombre en el catálogo.",
  example: "gsearchchar Anya",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const query = ctx.args.join(" ").trim();
    if (!query) {
      await ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ *𝗘scribe* parte del nombre. Ejemplo: *${ctx.prefix}gsearchchar Anya*`);
      return;
    }
    const character = db.findGachaCharacter(query);
    if (!character) {
      await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No encontré *${query}* en el catálogo.`);
      return;
    }
    const owned = db.getGachaCharacter(ctx.chat, character.characterId);
    await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ *${character.name}*\n❖ Serie » *${character.series}*\n⚥ Género » *${character.gender}*\n✰ Valor » *${(owned?.value ?? character.value).toLocaleString()}*\n♡ Estado » *${owned?.ownerId ? `Reclamado por ${owned.ownerId.split("@")[0]}` : "Libre"}*`);
  }
};

export default command;
