import { getGroupAlertConfig, saveGroupAlertConfig } from "#alerts";

export default {
  command: ["bye"],
  description: "Activa o desactiva la despedida en el grupo.",
  example: "bye on",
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
        `🌷 La despedida está *${config.bye ? "ON" : "OFF"}*.\n` +
        `> Usa *${usedPrefix}bye on* o *${usedPrefix}bye off*.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      saveGroupAlertConfig(chat, { bye: true });
      return melody.reply("🌷 Listo, la despedida quedó *activada* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      saveGroupAlertConfig(chat, { bye: false });
      return melody.reply("🌷 Listo, la despedida quedó *desactivada* para este grupo.");
    }

    return melody.reply(`🌷 Usa *${usedPrefix}bye on* o *${usedPrefix}bye off*.`);
  }
};
