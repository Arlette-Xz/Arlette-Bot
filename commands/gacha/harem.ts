import type { Command } from "#context";
import { db } from "#db";
import { displayName } from "#gacha";

const command: Command = {
  command: ["harem", "coleccion", "colección", "miswaifus", "claims"],
  description: "Muestra la colección de personajes del grupo.",
  example: "harem 2",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *𝗨sa* este comando dentro de un grupo.");
      return;
    }
    const mentioned = (ctx.msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || []) as string[];
    const quotedSender = (ctx.msg.message?.extendedTextMessage?.contextInfo?.participant || "") as string;
    const targetId = mentioned[0] || quotedSender || ctx.senderJid;
    const page = Math.max(1, Number.parseInt(ctx.args[0] || "1", 10) || 1);
    const perPage = 12;
    const total = db.getGachaHaremCount(ctx.chat, targetId);
    if (!total) {
      await ctx.reply(targetId === ctx.senderJid ? "ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Aún no tienes personajes. Usa *rw* para tirar." : `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ *${displayName(targetId)}* todavía no tiene personajes.`);
      return;
    }
    const pages = Math.ceil(total / perPage);
    if (page > pages) {
      await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Esa página no existe. Tu colección tiene *${pages}* páginas.`);
      return;
    }
    const list = db.getGachaHarem(ctx.chat, targetId, perPage, (page - 1) * perPage);
    const body = list.map((character, index) => `> ${((page - 1) * perPage) + index + 1}. *${character.name}* · ${character.value.toLocaleString()}`).join("\n");
    await ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ 𝗖𝗼𝗹𝗲𝗰𝗰𝗶𝗼́𝗻\n⌦ Usuario » *${displayName(targetId)}*\n♡ Personajes » *${total}*\n\n${body}\n\n> Página *${page}* de *${pages}* · ${ctx.prefix}harem ${page + 1}`);
  }
};

export default command;
