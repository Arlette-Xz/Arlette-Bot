import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { deleteUserAudio } from "#stickers";

export default {
  command: ["delaudio", "eliminaraudio", "ra"],
  description: "Elimina tu audio guardado para stickers con sonido.",
  example: "delaudio",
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

    const deleted = deleteUserAudio(userKey);
    if (!deleted) {
      return ctx.reply(
        `🎀 No tienes ningún audio guardado.\n` +
        `> Guarda uno con: *${usedPrefix}saveaudio*`
      );
    }

    return ctx.reply("🗑️ Tu audio guardado fue eliminado.");
  }
};
