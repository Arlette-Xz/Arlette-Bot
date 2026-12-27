import { getGroupAlertConfig, saveGroupAlertConfig } from "#alerts";

export default {
  command: ["alertas", "avisos"],
  description: "Activa o desactiva las alertas de admin y cambios del grupo.",
  example: "alertas on",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";
    const config = getGroupAlertConfig(chat);
    const estadoActual = config.alerts ? "ON" : "OFF";

    if (!arg) {
      return melody.reply(
        `⌗ 🔔 ׂ̼⃨ ⋮ *ALERTAS DEL GRUPO*\n\n` +
        `⃞̨࣪▒ ✨̨ᩧ 𝗘𝗌𝗍𝖺𝖽𝗈 : *${estadoActual}*\n` +
        `⃞̨࣪▒ 🛠️̨ᩧ 𝗔𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}alertas on*\n` +
        `⃞̨࣪▒ 💤̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}alertas off*\n` +
        `⃞̨࣪▒ 🎀̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : Notifica cambios de admin, nombre, descripción, ícono y ajustes del grupo.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      if (config.alerts) {
        return melody.reply("🔔 Las alertas ya estaban *activadas* en este grupo.");
      }

      saveGroupAlertConfig(chat, { alerts: true });
      return melody.reply("🔔 Listo, las alertas quedaron *activadas* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      if (!config.alerts) {
        return melody.reply("🔔 Las alertas ya estaban *desactivadas* en este grupo.");
      }

      saveGroupAlertConfig(chat, { alerts: false });
      return melody.reply("🔔 Listo, las alertas quedaron *desactivadas* para este grupo.");
    }

    return melody.reply(
      `🔔 Usa *${usedPrefix}alertas on* / *off* o *${usedPrefix}avisos on* / *off*.`
    );
  }
};
