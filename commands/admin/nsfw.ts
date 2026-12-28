import { db } from "#db";

export default {
  command: ["nsfw"],
  description: "Activa o desactiva el contenido NSFW en el grupo.",
  example: "nsfw on",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";
    const group = db.getGroup(chat);
    const estadoActual = group.nsfw ? "ON" : "OFF";

    if (!arg) {
      return melody.reply(
        `⌗ 🔞 ׂ̼⃨ ⋮ *NSFW DEL GRUPO*\n\n` +
        `⃞̨࣪▒ ✨̨ᩧ 𝗘𝗌𝗍𝖺𝖽𝗈 : *${estadoActual}*\n` +
        `⃞̨࣪▒ 🛠️̨ᩧ 𝗔𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}nsfw on* / *enable* / *1*\n` +
        `⃞̨࣪▒ 💤̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}nsfw off* / *disable* / *0*\n` +
        `⃞̨࣪▒ 🎀̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : Permite o bloquea los comandos NSFW en este grupo.`
      );
    }

    if (arg === "on" || arg === "enable" || arg === "activar" || arg === "1") {
      if (group.nsfw) {
        return melody.reply("🔞 El modo NSFW ya estaba *activado* en este grupo.");
      }

      db.setGroupSetting(chat, "nsfw", true);
      return melody.reply("🔞 Listo, el modo NSFW quedó *activado* para este grupo.");
    }

    if (arg === "off" || arg === "disable" || arg === "desactivar" || arg === "0") {
      if (!group.nsfw) {
        return melody.reply("🔞 El modo NSFW ya estaba *desactivado* en este grupo.");
      }

      db.setGroupSetting(chat, "nsfw", false);
      return melody.reply("🔞 Listo, el modo NSFW quedó *desactivado* para este grupo.");
    }

    return melody.reply(
      `🔞 Usa *${usedPrefix}nsfw on* / *enable* / *1* o *${usedPrefix}nsfw off* / *disable* / *0*.`
    );
  }
};
