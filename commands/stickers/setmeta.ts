import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const SEPARATORS = ["/", "|", "•"];

const stickerMetaStore: Map<string, { pack: string; author: string }> =
  ((globalThis as any).__arletteStickerMeta ??= new Map());

export function getStickerMeta(userId: string): { pack: string; author: string } | null {
  const cached = stickerMetaStore.get(userId);
  if (cached) return cached;

  if (db.hasUser(userId)) {
    const u = db.getUser(userId);
    if (u.stickerPack || u.stickerAuthor) {
      const meta = { pack: u.stickerPack, author: u.stickerAuthor };
      stickerMetaStore.set(userId, meta);
      return meta;
    }
  }
  return null;
}

function parseMetaInput(input: string): { pack: string; author: string } {
  let sepIdx = -1;
  for (let i = 0; i < SEPARATORS.length; i++) {
    const idx = input.indexOf(SEPARATORS[i]);
    if (idx !== -1 && (sepIdx === -1 || idx < sepIdx)) {
      sepIdx = idx;
    }
  }

  if (sepIdx !== -1) {
    return {
      pack: input.slice(0, sepIdx).trim(),
      author: input.slice(sepIdx + 1).trim()
    };
  }

  return {
    pack: input,
    author: ""
  };
}

export default {
  command: ["setmeta", "setpack", "setwm"],
  description: "Configura tu pack y autor para tus stickers (usa /, | o • para separar o pon solo 1).",
  example: "setmeta Mi Pack / Mi Nombre",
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
      const current = getStickerMeta(userKey);
      if (current) {
        return ctx.reply(
          `🎀 Tu meta actual de stickers:\n` +
          `> Pack: *${current.pack || "-"}*\n` +
          `> Autor: *${current.author || "-"}*\n\n` +
          `> Para borrarlo: *${usedPrefix}setmeta borrar*`
        );
      }
      return ctx.reply(
        `🎀 Configura tu pack y autor para los stickers.\n` +
        `> Ambos: *${usedPrefix}setmeta Mi Pack / Mi Autor*\n` +
        `> Solo uno: *${usedPrefix}setmeta Mi Pack*\n` +
        `> Borrar: *${usedPrefix}setmeta borrar*`
      );
    }

    if (["borrar", "clear", "reset", "eliminar"].includes(input.toLowerCase())) {
      stickerMetaStore.delete(userKey);
      db.updateUser(userKey, { stickerPack: "", stickerAuthor: "" });
      return ctx.reply("🗑️ Tu meta de stickers fue eliminado.");
    }

    const { pack, author } = parseMetaInput(input);
    stickerMetaStore.set(userKey, { pack, author });
    db.updateUser(userKey, { stickerPack: pack, stickerAuthor: author });

    return ctx.reply(
      `🌸 Meta de stickers guardado:\n` +
      `> Pack: *${pack || "-"}*\n` +
      `> Autor: *${author || "-"}*`
    );
  }
};
