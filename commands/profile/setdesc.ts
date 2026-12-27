import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const MAX_LENGTH = 150;

export default {
  command: ["setdesc", "setdescripcion", "descripcion", "desc"],
  description: "Establece o borra la descripción de tu perfil.",
  example: "setdesc Amante del café y los animes",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, args = [] } = ctx;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const user = db.getUser(userKey);
    const input = args.join(" ").trim();

    if (!input) {
      if (user.description) {
        db.updateUser(userKey, { description: "" });
        if (typeof db.save === "function") db.save();
        return ctx.reply("🗑️ Tu descripción fue eliminada.");
      }

      return ctx.reply(
        `🎀 Escribe una descripción para tu perfil (máximo ${MAX_LENGTH} caracteres).\n` +
        `> Ejemplo: *${usedPrefix}setdesc Hola, soy nuev@*\n` +
        `> Para borrarla, envía *${usedPrefix}setdesc* sin texto.`
      );
    }

    if (input.length > MAX_LENGTH) {
      return ctx.reply(
        `🎀 La descripción es demasiado larga (${input.length}/${MAX_LENGTH} caracteres).`
      );
    }

    db.updateUser(userKey, { description: input });
    if (typeof db.save === "function") db.save();

    return ctx.reply(`📝 Tu descripción se ha actualizado a:\n> *${input}*`);
  }
};
