import type { Command } from "#context";
import { ensureGachaCatalog, findCharacter, getSafeCharacterImage } from "#gacha";

const command: Command = {
  command: ["charimage", "waifuimage", "cimage", "wimage"],
  description: "Muestra una imagen segura de un personaje.",
  example: "charimage Jericho",
  async execute(ctx) {
    ensureGachaCatalog();
    const query = ctx.args.join(" ").trim();
    if (!query) return ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ \`𝗘scribe\` un personaje. Ejemplo: *${ctx.prefix}charimage Jericho*`);
    const character = findCharacter(query);
    if (!character) return ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No encontré *${query}* en el catálogo.`);
    const image = await getSafeCharacterImage(character);
    if (!image) return ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No pude encontrar una imagen segura para *${character.name}* esta vez.`);
    await ctx.client.sendMessage(ctx.chat, { image, caption: `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ *${character.name}*\n> 🎀 Serie: *${character.series}*` }, { quoted: ctx.msg });
  }
};
export default command;
