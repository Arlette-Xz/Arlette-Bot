import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog } from "#gacha";

const command: Command = {
  command: ["gacha"],
  description: "Muestra los datos del gacha de este grupo.",
  example: "gacha",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    ensureGachaCatalog();
    const characters = db.getGachaTop(ctx.chat, 1);
    const text = `ᗜᗜ ׂ₎🎴ິㅤ࣭ㅤׄㅤ 𝗚𝗮𝗰𝗵𝗮 · 𝗔𝗿𝗹𝗲𝘁𝘁𝗲\n\n✦ Catálogo » *${db.getGachaCatalogSize().toLocaleString()}* personajes\n♡ Colección » *por grupo*\n⏱ Tirada » cada *5 minutos*\n⌛ Claim » responde a una tirada en *90 segundos*\n\n✧ *Comandos*\n> ${ctx.prefix}rw — tirar personaje\n> ${ctx.prefix}claim — reclamar respondiendo la tirada\n> ${ctx.prefix}harem — ver colección\n> ${ctx.prefix}charinfo <nombre> — consultar personaje\n> ${ctx.prefix}vote <nombre> — subir valor\n> ${ctx.prefix}gtop — ranking de este grupo\n\n${characters[0] ? `✰ Valor más alto » *${characters[0].name}* (${characters[0].value.toLocaleString()})` : "Tira una primera carta para comenzar la colección del grupo."}`;
    await ctx.reply(text);
  }
};

export default command;
