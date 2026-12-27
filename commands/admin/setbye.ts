import { saveGroupAlertConfig } from "#alerts";

export default {
  command: ["setbye"],
  description: "Configura el mensaje de despedida del grupo.",
  example: "setbye ¡Adiós @user!",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("🎀 Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim() : "";
    if (!arg) {
      return melody.reply(
        `🌷 Escribe el nuevo mensaje de despedida.\n` +
        `> Variables: *@user*, *@group*, *@desc*, *@time*\n` +
        `> Ejemplo: *${usedPrefix}setbye ¡Adiós @user! Saliste de @group (@time)*`
      );
    }

    saveGroupAlertConfig(chat, { byeText: arg });
    return melody.reply("🌷 Mensaje de despedida guardado correctamente.");
  }
};
