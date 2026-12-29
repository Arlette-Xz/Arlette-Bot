import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog, formatRemaining } from "#gacha";

const command: Command = {
  command: ["rollwaifu", "rw", "roll", "tirar"],
  description: "Saca un personaje aleatorio para reclamar.",
  example: "rw",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ꕥ El gacha funciona en grupos.");
      return;
    }
    const now = Date.now();
    const readyAt = db.trySetGachaCooldown(ctx.chat, ctx.senderJid, "roll", now, now + 5 * 60_000);
    if (readyAt > 0) {
      await ctx.reply(`ꕥ Espera *${formatRemaining(readyAt - now)}* para volver a tirar.`);
      return;
    }
    try {
      ensureGachaCatalog();
      const character = db.getRandomGachaCharacter(ctx.chat);
      if (!character) {
        db.setGachaCooldown(ctx.chat, ctx.senderJid, "roll", 0);
        await ctx.reply("ꕥ Ya se reclamaron todos los personajes del catálogo en este grupo.");
        return;
      }
      const existing = db.getGachaCharacter(ctx.chat, character.characterId);
      const owner = existing?.ownerId ? `Reclamado por ${existing.ownerId.split("@")[0]}` : "Libre";
      const sent = await ctx.client.sendMessage(ctx.chat, {
        text: `❀ 𝗚𝗮𝗰𝗵𝗮 · 𝗧𝗶𝗿𝗮𝗱𝗮\n\nꕥ *${character.name}*\n⚥ Género » *${character.gender}*\n❖ Serie » *${character.series}*\n✰ Valor » *${character.value.toLocaleString()}*\n♡ Estado » *${owner}*\n\n> Responde a este mensaje con *${ctx.prefix}claim* en los próximos 90 segundos. Quien tiró tiene 15 segundos de protección.`
      }, { quoted: ctx.msg });
      if (!sent.key.id) throw new Error("No se recibió el ID de la tirada");
      db.saveGachaRoll(ctx.chat, sent.key.id, character.characterId, ctx.senderJid, now + 90_000, now + 15_000);
    } catch (error) {
      db.setGachaCooldown(ctx.chat, ctx.senderJid, "roll", 0);
      throw error;
    }
  }
};

export default command;
