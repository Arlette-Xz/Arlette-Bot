import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const stickerMetaStore: Map<string, { pack: string; author: string }> =
  ((globalThis as any).__arletteStickerMeta ??= new Map());

export function getStickerMeta(userId: string) {
  return stickerMetaStore.get(userId) || null;
}

export default {
  command: ["setmeta", "setpack", "setwm", "wm"],
  description: "Configura tu pack y autor para tus stickers (usa | para separar o pon solo 1).",
  example: "setmeta Mi Pack | Mi Nombre",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix, text } = ctx;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const input = (text || "").trim();
    if (!input) {
      const current = stickerMetaStore.get(userKey);
      if (current) {
        return ctx.reply(
          `🎀 Tu meta actual de stickers:\n` +
          `> Pack: *${current.pack || "(oculto)"}*\n` +
          `> Autor: *${current.author || "(oculto)"}*\n\n` +
          `> Para borrarlo: *${usedPrefix}setmeta borrar*`
        );
      }
      return ctx.reply(
        `🎀 Configura tu pack y autor para los stickers.\n` +
        `> Ambos: *${usedPrefix}setmeta Mi Pack | Mi Autor*\n` +
        `> Solo uno (el otro oculto): *${usedPrefix}setmeta Mi Pack*\n` +
        `> Borrar: *${usedPrefix}setmeta borrar*`
      );
    }

    if (["borrar", "clear", "reset", "eliminar"].includes(input.toLowerCase())) {
      stickerMetaStore.delete(userKey);
      return ctx.reply("🗑️ Tu meta de stickers fue eliminado.");
    }

    let pack = "";
    let author = "";

    if (input.includes("|")) {
      const parts = input.split("|");
      pack = (parts[0] || "").trim();
      author = (parts.slice(1).join("|") || "").trim();
    } else {
      pack = input;
      author = "";
    }

    stickerMetaStore.set(userKey, { pack, author });

    return ctx.reply(
      `🌸 Meta de stickers guardado:\n` +
      `> Pack: *${pack || "(oculto)"}*\n` +
      `> Autor: *${author || "(oculto)"}*`
    );
  }
};
