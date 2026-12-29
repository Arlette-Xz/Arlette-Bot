import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog, findCharacter } from "#gacha";
const command: Command = {
  command: ["setfav", "setfavourite"], description: "Elige tu personaje favorito.", example: "setfav Jericho",
  async execute(ctx) {
    ensureGachaCatalog(); const query = ctx.args.join(" ").trim();
    if (!query) return ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ \`𝗘scribe\` el personaje que quieres marcar como favorito.`);
    const character = findCharacter(query); if (!character) return ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No encontré *${query}*.`);
    const id = character.id || character.characterId || "";
    if (!db.getGachaCharacter(ctx.chat, id) || db.getGachaCharacter(ctx.chat, id)?.ownerId !== ctx.senderJid) return ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *${character.name}* no está en tu colección.`);
    db.setGachaFavorite(ctx.chat, ctx.senderJid, id);
    await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ *${character.name}* ahora es tu personaje favorito.`);
  }
}; export default command;
