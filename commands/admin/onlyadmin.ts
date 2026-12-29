import { db } from "#db";

export default {
  command: ["onlyadmin", "soloadmin", "modoadmin"],
  description: "Activa o desactiva el modo donde solo los administradores pueden usar comandos.",
  example: "onlyadmin on",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix, groupMetadata } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("🦢 Este comando solo funciona en grupos.");
    }

    const groupData = db.getGroup(chat, groupMetadata?.subject);
    const isActive = groupData.onlyadmin;
    const arg = typeof text === "string" ? text.trim().toLowerCase() : "";

    if (!arg) {
      return melody.reply(
        `⌗ 🛡️ ׂ̼⃨ ⋮ *MODO ONLYADMIN*\n\n` +
        `⃞̨࣪▒ ✨̨ᩧ 𝗘𝗌𝗍𝖺𝖽𝗈 : *${isActive ? "ON" : "OFF"}*\n` +
        `⃞̨࣪▒ 🛠️̨ᩧ 𝗔𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}onlyadmin on*\n` +
        `⃞̨࣪▒ 💤̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}onlyadmin off*\n` +
        `⃞̨࣪▒ 🎀̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : Permite que solo administradores usen comandos del bot.`
      );
    }

    if (arg === "on" || arg === "activar" || arg === "1") {
      if (isActive) {
        return melody.reply("✨️ El modo *OnlyAdmin* ya estaba *activado* en este grupo.");
      }
      db.setGroupSetting(chat, "onlyadmin", true);
      return melody.reply("✨️ Listo, el modo *OnlyAdmin* quedó *activado* para este grupo.");
    }

    if (arg === "off" || arg === "desactivar" || arg === "0") {
      if (!isActive) {
        return melody.reply("✨️ El modo *OnlyAdmin* ya estaba *desactivado* en este grupo.");
      }
      db.setGroupSetting(chat, "onlyadmin", false);
      return melody.reply("✨️ Listo, el modo *OnlyAdmin* quedó *desactivado* para este grupo.");
    }

    return melody.reply(
      `✨️ Usa *${usedPrefix}onlyadmin on* / *off* o *${usedPrefix}soloadmin on* / *off*.`
    );
  }
};
