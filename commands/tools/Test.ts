import { isLidUser, jidNormalizedUser } from "baileys";

export default {
  command: ["cleanlid", "clearlid"],
  description: "Limpia el registro LID de un usuario en la DB.",
  example: "cleanlid @usuario",
  async execute(ctx) {
    const { msg, prefix: usedPrefix, text } = ctx;

    const ctxInfo = msg?.message?.extendedTextMessage?.contextInfo;
    let mentioned = ctxInfo?.mentionedJid?.[0];

    let target = mentioned;
    if (!target && text) {
      const t = text.trim().replace("@", "");
      if (t.includes("@lid") || t.includes("@s.whatsapp.net")) target = t;
    }

    if (!target) {
      return ctx.reply(
        `🧼 Uso: *${usedPrefix}cleanlid @usuario* o *${usedPrefix}cleanlid 123456789012345@lid*`
      );
    }

    const normalized = jidNormalizedUser(target);
    const isLid = isLidUser(normalized);

    if (!isLid) {
      return ctx.reply(
        `🧼 Ese JID no es un LID: ${normalized}\n> Usa *${usedPrefix}cleanlid* solo con LIDs.`
      );
    }

    try {
      if (typeof db.deleteUser === "function") {
        db.deleteUser(normalized);
      } else if (typeof db.setUser === "function") {
        db.setUser(normalized, { stickerPack: "", stickerAuthor: "" });
      } else {
        return ctx.reply("🧼 Tu DB no tiene método para borrar usuarios.");
      }

      return ctx.reply(`🧼 LID limpiado: ${normalized}`);
    } catch (err) {
      console.error("Error en cleanlid:", err);
      return ctx.reply("🧼 No pude limpiar ese LID.");
    }
  },
};
