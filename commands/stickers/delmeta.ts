import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const stickerMetaStore: Map<string, { pack: string; author: string }> =
  ((globalThis as any).__arletteStickerMeta ??= new Map());

export default {
  command: ["delmeta", "resetmeta", "clearmeta"],
  description: "Elimina tu pack y autor guardados para stickers.",
  example: "delmeta",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const hadStore = stickerMetaStore.has(userKey);
    const hadDb = Boolean(dbUser?.stickerPack || dbUser?.stickerAuthor);

    if (!hadStore && !hadDb) {
      return ctx.reply(
        `🎀 No tienes un meta personalizado guardado.\n` +
        `> Configúralo con: *${usedPrefix}setmeta pack / autor*`
      );
    }

    stickerMetaStore.delete(userKey);
    db.updateUser(userKey, { stickerPack: "", stickerAuthor: "" });

    return ctx.reply("🗑️ Tu meta de stickers fue eliminado.");
  }
};
