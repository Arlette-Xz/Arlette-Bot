import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

export default {
  command: ["setgenre", "setgenero", "genero"],
  description: "Establece tu género (hombre o mujer) en tu perfil.",
  example: "setgenre mujer",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, args = [] } = ctx;

    const input = (args.join(" ") || "").trim().toLowerCase();
    let gender = "";
    if (["hombre", "masculino", "chico", "h", "m"].includes(input)) {
      gender = "Hombre";
    } else if (["mujer", "femenino", "chica", "f"].includes(input)) {
      gender = "Mujer";
    }

    if (!gender) {
      return ctx.reply(
        `🎀 Indica un género válido: *hombre* o *mujer*.\n> Ejemplo: *${usedPrefix}setgenre mujer*`
      );
    }

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    db.updateUser(userKey, { gender });

    return ctx.reply(`🌸 Tu género se ha actualizado a: *${gender}*`);
  }
};
