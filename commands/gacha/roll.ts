import type { Command } from "#context";
import { db } from "#db";
import { ensureGachaCatalog, formatRemaining } from "#gacha";
import { getSafeCharacterImage } from "#gacha-images";

const command: Command = {
  command: ["rollwaifu", "rw", "roll", "tirar"],
  description: "Saca un personaje aleatorio para reclamar.",
  example: "rw",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ `𝗨sa` este comando dentro de un grupo.");
      return;
    }
    const now = Date.now();
    const readyAt = db.trySetGachaCooldown(ctx.chat, ctx.senderJid, "roll", now, now + 5 * 60_000);
    if (readyAt > 0) {
      await ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ *𝗘spera* ${formatRemaining(readyAt - now)} para volver a tirar.`);
      return;
    }
    try {
      ensureGachaCatalog();
      const character = db.getRandomGachaCharacter(ctx.chat);
      if (!character) {
        db.setGachaCooldown(ctx.chat, ctx.senderJid, "roll", 0);
        await ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No quedan personajes disponibles en el catálogo de este grupo.");
        return;
      }
      const existing = db.getGachaCharacter(ctx.chat, character.characterId);
      const owner = existing?.ownerId ? `Reclamado por @${existing.ownerId.split("@")[0]}` : "Libre";
      const caption = `ᗜᗜ ׂ₎🎴ິㅤ࣭ㅤׄㅤ 𝗚𝗮𝗰𝗵𝗮 · 𝗧𝗶𝗿𝗮𝗱𝗮\n\n> 🩰 *${character.name}*\n> 🦢 Género: *${character.gender}*\n> 🎀 Serie: *${character.series}*\n> 🪞 Valor: *${character.value.toLocaleString()}*\n> 🫧 Estado: *${owner}*\n\nᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ *𝗥esponde* a esta tirada con *${ctx.prefix}claim* en 90 segundos. Quien tiró tiene protección por 15 segundos.`;
      const image = await getSafeCharacterImage(character);
      const sent = image
        ? await ctx.client.sendMessage(ctx.chat, { image, caption, mentions: existing?.ownerId ? [existing.ownerId] : [] }, { quoted: ctx.msg })
        : await ctx.client.sendMessage(ctx.chat, { text: `${caption}\n\n> No encontré una imagen segura esta vez; puedes reclamar el personaje igual.`, mentions: existing?.ownerId ? [existing.ownerId] : [] }, { quoted: ctx.msg });
      if (!sent.key.id) throw new Error("No se recibió el ID de la tirada");
      db.saveGachaRoll(ctx.chat, sent.key.id, character.characterId, ctx.senderJid, now + 90_000, now + 15_000);
    } catch (error) {
      db.setGachaCooldown(ctx.chat, ctx.senderJid, "roll", 0);
      throw error;
    }
  }
};

export default command;
