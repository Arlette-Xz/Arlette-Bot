import { getGroupAlertConfig, saveGroupAlertConfig } from "#alerts";

export default {
  command: ["alertas", "avisos"],
  description: "Activa o desactiva las alertas de admin y apertura/cierre del grupo.",
  example: "alertas on",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("🎀 Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";
    const config = getGroupAlertConfig(chat);

    if (!arg) {
      return melody.reply(
        `🔔 Las alertas están *${config.alerts ? "ON" : "OFF"}*.\n` +
        `> Usa *${usedPrefix}alertas on* / *off* o *${usedPrefix}avisos on* / *off*.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      saveGroupAlertConfig(chat, { alerts: true });
      return melody.reply("🔔 Listo, las alertas y avisos del grupo quedaron *activados*.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      saveGroupAlertConfig(chat, { alerts: false });
      return melody.reply("🔔 Listo, las alertas y avisos del grupo quedaron *desactivados*.");
    }

    return melody.reply(
      `🔔 Usa *${usedPrefix}alertas on* / *off* o *${usedPrefix}avisos on* / *off*.`
    );
  }
};
