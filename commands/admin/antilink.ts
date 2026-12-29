import { db } from "#db";

export default {
  command: ["antilink", "antienlace", "antilinks"],
  description: "Activa o desactiva la eliminación automática por enlaces en el grupo.",
  example: "antilink on",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix, groupMetadata } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";
    const groupData = db.getGroup(chat, groupMetadata?.subject);
    const estadoActual = groupData.antilink ? "ON" : "OFF";

    if (!arg) {
      return melody.reply(
        `⌗ 🔗 ׂ̼⃨ ⋮ *ANTILINK DEL GRUPO*\n\n` +
        `⃞̨࣪▒ ✨̨ᩧ 𝗘𝗌𝗍𝖺𝖽𝗈 : *${estadoActual}*\n` +
        `⃞̨࣪▒ 🛠️̨ᩧ 𝗔𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}antilink on*\n` +
        `⃞̨࣪▒ 💤̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}antilink off*\n` +
        `⃞̨࣪▒ 🎀̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : Elimina mensajes con enlaces y expulsa a quien los envíe.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      if (groupData.antilink) {
        return melody.reply("🔗 El antilink ya estaba *activado* en este grupo.");
      }

      db.setGroupSetting(chat, "antilink", true);
      return melody.reply("🔗 Listo, el antilink quedó *activado* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      if (!groupData.antilink) {
        return melody.reply("🔗 El antilink ya estaba *desactivado* en este grupo.");
      }

      db.setGroupSetting(chat, "antilink", false);
      return melody.reply("🔗 Listo, el antilink quedó *desactivado* para este grupo.");
    }

    return melody.reply(
      `🔗 Usa *${usedPrefix}antilink on* / *off* o *${usedPrefix}antienlace on* / *off*.`
    );
  }
};
