import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["gsearchchar", "personajebuscar", "buscarchar"],
  description: "Busca personajes por nombre en el catálogo.",
  example: "gsearchchar Anya",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ꕥ El gacha funciona en grupos.");
      return;
    }
    ensureGachaCatalog();
    const query = ctx.args.join(" ").trim();
    if (!query) {
      await ctx.reply(`ꕥ Escribe parte del nombre. Ejemplo: *${ctx.prefix}gsearchchar Anya*`);
      return;
    }
    const character = db.findGachaCharacter(query);
    if (!character) {
      await ctx.reply(`ꕥ No encontré *${query}* en el catálogo.`);
      return;
    }
    const owned = db.getGachaCharacter(ctx.chat, character.characterId);
    await ctx.reply(`❀ *${character.name}*\n❖ Serie » *${character.series}*\n⚥ Género » *${character.gender}*\n✰ Valor » *${(owned?.value ?? character.value).toLocaleString()}*\n♡ Estado » *${owned?.ownerId ? `Reclamado por ${owned.ownerId.split("@")[0]}` : "Libre"}*`);
  }
};

export default command;
