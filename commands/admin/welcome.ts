import { getGroupAlertConfig, saveGroupAlertConfig } from "#alerts";

export default {
  command: ["welcome"],
  description: "Activa o desactiva la bienvenida en el grupo.",
  example: "welcome on",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";
    const config = getGroupAlertConfig(chat);
    const estadoActual = config.welcome ? "ON" : "OFF";

    if (!arg) {
      return melody.reply(
        `⌗ 🌸 ׂ̼⃨ ⋮ *BIENVENIDA DEL GRUPO*\n\n` +
        `⃞̨࣪▒ ✨̨ᩧ 𝗘𝗌𝗍𝖺𝖽𝗈 : *${estadoActual}*\n` +
        `⃞̨࣪▒ 🛠️̨ᩧ 𝗔𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}welcome on*\n` +
        `⃞̨࣪▒ 💤̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}welcome off*\n` +
        `⃞̨࣪▒ 🎀̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : Envía un mensaje de bienvenida cuando entra un nuevo miembro.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      if (config.welcome) {
        return melody.reply("🌸 La bienvenida ya estaba *activada* en este grupo.");
      }

      saveGroupAlertConfig(chat, { welcome: true });
      return melody.reply("🌸 Listo, la bienvenida quedó *activada* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      if (!config.welcome) {
        return melody.reply("🌸 La bienvenida ya estaba *desactivada* en este grupo.");
      }

      saveGroupAlertConfig(chat, { welcome: false });
      return melody.reply("🌸 Listo, la bienvenida quedó *desactivada* para este grupo.");
    }

    return melody.reply(`🌸 Usa *${usedPrefix}welcome on* o *${usedPrefix}welcome off*.`);
  }
};
