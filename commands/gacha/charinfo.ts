import type { Command } from "#context";
import { db } from "#db";
import { findCharacter, displayName, ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["charinfo", "winfo", "cinfo", "waifuinfo"],
  description: "Consulta la ficha y el estado de un personaje.",
  example: "charinfo Anya Forger",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const query = ctx.args.join(" ").trim();
    if (!query) {
      await ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ *𝗘scribe* el nombre del personaje. Ejemplo: *${ctx.prefix}charinfo Anya Forger*`);
      return;
    }
    const character = findCharacter(query);
    if (!character) {
      await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No encontré *${query}* en el catálogo.`);
      return;
    }
    const characterId = character.id || character.characterId;
    if (!characterId) {
      await ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No pude identificar ese personaje en el catálogo.");
      return;
    }
    const state = db.getGachaCharacter(ctx.chat, characterId);
    const owner = state?.ownerId ? displayName(state.ownerId) : "Libre";
    await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ 𝗙𝗶𝗰𝗵𝗮 𝗱𝗲 𝗽𝗲𝗿𝘀𝗼𝗻𝗮𝗷𝗲\n\nᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Nombre » *${character.name}*\n⚥ Género » *${character.gender}*\n❖ Serie » *${character.series}*\n✰ Valor » *${(state?.value ?? character.value).toLocaleString()}*\n♡ Estado » *${owner}*`);
  }
};

export default command;
