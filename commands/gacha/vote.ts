import type { Command } from "#context";
import { db } from "#db";
import { findCharacter, formatRemaining, ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["vote", "votar"],
  description: "Vota por un personaje de tu colección y aumenta su valor.",
  example: "vote Anya Forger",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ꕥ El gacha funciona en grupos.");
      return;
    }
    ensureGachaCatalog();
    const query = ctx.args.join(" ").trim();
    if (!query) {
      await ctx.reply(`ꕥ Indica el personaje de tu colección. Ejemplo: *${ctx.prefix}vote Anya Forger*`);
      return;
    }
    const character = findCharacter(query);
    if (!character) {
      await ctx.reply(`ꕥ No encontré *${query}* en el catálogo.`);
      return;
    }
    const characterId = character.id || character.characterId;
    if (!characterId) {
      await ctx.reply("ꕥ No pude identificar ese personaje en el catálogo.");
      return;
    }
    const owned = db.getGachaCharacter(ctx.chat, characterId);
    if (!owned || owned.ownerId !== ctx.senderJid) {
      await ctx.reply(`ꕥ Solo quien tenga a *${character.name}* en su colección puede votar por ella.`);
      return;
    }
    const result = db.voteGachaCharacter(ctx.chat, ctx.senderJid, characterId, Date.now());
    if (result.status === "cooldown") {
      await ctx.reply(`ꕥ Ya votaste por *${character.name}*. Vuelve en *${formatRemaining(result.remaining || 0)}*.`);
      return;
    }
    if (result.status !== "ok") {
      await ctx.reply("ꕥ No pude registrar el voto; prueba otra vez.");
      return;
    }
    await ctx.reply(`❀ Tu voto quedó para *${character.name}*.\n> Nuevo valor » *${(result.value || 0).toLocaleString()}*`);
  }
};

export default command;
