import { getGroupAlertConfig, saveGroupAlertConfig } from "#alerts";

export default {
  command: ["bye"],
  description: "Activa o desactiva la despedida en el grupo.",
  example: "bye on",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";
    const config = getGroupAlertConfig(chat);
    const estadoActual = config.bye ? "ON" : "OFF";

    if (!arg) {
      return melody.reply(
        `⌗ 🌷 ׂ̼⃨ ⋮ *DESPEDIDA DEL GRUPO*\n\n` +
        `⃞̨࣪▒ ✨̨ᩧ 𝗘𝗌𝗍𝖺𝖽𝗈 : *${estadoActual}*\n` +
        `⃞̨࣪▒ 🛠️̨ᩧ 𝗔𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}bye on*\n` +
        `⃞̨࣪▒ 💤̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}bye off*\n` +
        `⃞̨࣪▒ 🎀̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : Envía un mensaje cuando un miembro sale o es eliminado del grupo.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      if (config.bye) {
        return melody.reply("🌷 La despedida ya estaba *activada* en este grupo.");
      }

      saveGroupAlertConfig(chat, { bye: true });
      return melody.reply("🌷 Listo, la despedida quedó *activada* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      if (!config.bye) {
        return melody.reply("🌷 La despedida ya estaba *desactivada* en este grupo.");
      }

      saveGroupAlertConfig(chat, { bye: false });
      return melody.reply("🌷 Listo, la despedida quedó *desactivada* para este grupo.");
    }

    return melody.reply(`🌷 Usa *${usedPrefix}bye on* o *${usedPrefix}bye off*.`);
  }
};
