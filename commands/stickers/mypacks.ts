import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";
import { getUserPacksMap, listUserPacks, normalizePackKey } from "#stickers";

export default {
  command: ["mypacks", "spack", "stickerpack"],
  description: "Lista tus packs de stickers o envía uno usando stickerPack de Baileys.",
  example: "mypacks Anime",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = ctx;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const query = (text || "").trim();
    const packs = listUserPacks(userKey);

    if (!query) {
      if (!packs.length) {
        return ctx.reply(
          `🎀 Aún no tienes packs creados.\n` +
          `> Crea uno con: *${usedPrefix}addspack Nombre del Pack*`
        );
      }

      const lines = packs.map(
        (p, idx) => `${idx + 1}. *${p.name}* (${p.stickers.length} stickers)`
      );
      return ctx.reply(
        `🌸 *Tus Packs de Stickers*\n\n` +
        `${lines.join("\n")}\n\n` +
        `> Enviar: *${usedPrefix}mypacks Nombre del Pack*\n` +
        `> Borrar: *${usedPrefix}delspack Nombre del Pack*`
      );
    }

    const target = getUserPacksMap(userKey).get(normalizePackKey(query));
    if (!target) {
      return ctx.reply(`🎀 No encontré un pack llamado *${query}*.`);
    }

    if (!target.stickers.length) {
      return ctx.reply(
        `🎀 El pack *${target.name}* está vacío.\n` +
        `> Responde a un sticker con *${usedPrefix}addspack ${target.name}*`
      );
    }

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const botName = settings?.name || "Arlette-Bot";
    const publisher = dbUser?.stickerAuthor || dbUser?.pushName || msg?.pushName || botName;
    const buffers = target.stickers.map((s) => Buffer.from(s.dataBase64, "base64"));

    try {
      await sock.sendMessage(
        chat,
        {
          stickerPack: {
            name: target.name,
            publisher,
            description: `Pack creado por ${botName}`,
            cover: buffers[0],
            stickers: target.stickers.map((s, i) => ({
              data: buffers[i],
              emojis: s.emojis?.length ? s.emojis : ["🎀"]
            }))
          }
        },
        { quoted: msg }
      );
    } catch (err) {
      console.error("Error al enviar stickerPack:", err);
      return ctx.reply("🎀 No pude enviar ese pack de stickers.");
    }
  }
};
