import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";
import { getStickerMeta } from "./setmeta.ts";

export default {
  command: ["mymeta", "getmeta"],
  description: "Muestra tu pack y autor configurados para stickers.",
  example: "getmeta",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, prefix: usedPrefix, text } = ctx;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const sub = (text || "").trim().toLowerCase();
    if (["borrar", "clear", "reset", "eliminar"].includes(sub)) {
      db.updateUser(userKey, { stickerPack: "", stickerAuthor: "" });
      const store = (globalThis as any).__arletteStickerMeta as Map<string, unknown> | undefined;
      store?.delete(userKey);
      return ctx.reply("🗑️ Tu meta de stickers fue eliminado.");
    }

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const storeMeta = getStickerMeta(userKey);

    const savedPack = dbUser?.stickerPack || storeMeta?.pack || "";
    const savedAuthor = dbUser?.stickerAuthor || storeMeta?.author || "";
    const hasCustom = Boolean(dbUser?.stickerPack || dbUser?.stickerAuthor || storeMeta);

    const pack = hasCustom ? savedPack : settings?.name || "Arlette-Bot";
    const author = hasCustom ? savedAuthor : dbUser?.pushName || ctx.user?.pushName || msg?.pushName || "Usuario";
    const origin = hasCustom ? "Personalizado" : "Predeterminado";

    return ctx.reply(
      `🎀 *Metadata de Stickers* (${origin})\n` +
      `> Pack: *${pack || "-"}*\n` +
      `> Autor: *${author || "-"}*\n\n` +
      `> Cambiar: *${usedPrefix}setmeta pack / autor*\n` +
      `> Borrar: *${usedPrefix}meta borrar*`
    );
  }
};
