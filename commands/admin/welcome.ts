import { getGroupAlertConfig, saveGroupAlertConfig } from "#alerts";

export default {
  command: ["welcome"],
  description: "Activa o desactiva la bienvenida en el grupo.",
  example: "welcome on",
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
        `🌸 La bienvenida está *${config.welcome ? "ON" : "OFF"}*.\n` +
        `> Usa *${usedPrefix}welcome on* o *${usedPrefix}welcome off*.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      saveGroupAlertConfig(chat, { welcome: true });
      return melody.reply("🌸 Listo, la bienvenida quedó *activada* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      saveGroupAlertConfig(chat, { welcome: false });
      return melody.reply("🌸 Listo, la bienvenida quedó *desactivada* para este grupo.");
    }

    return melody.reply(`🌸 Usa *${usedPrefix}welcome on* o *${usedPrefix}welcome off*.`);
  }
};
