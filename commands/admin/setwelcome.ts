import { saveGroupAlertConfig } from "#alerts";

export default {
  command: ["setwelcome"],
  description: "Configura el mensaje de bienvenida del grupo.",
  example: "setwelcome ¡Bienvenid@ @user a @group!",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("🎀 Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim() : "";
    if (!arg) {
      return melody.reply(
        `🌸 Escribe el nuevo mensaje de bienvenida.\n` +
        `> Variables: *@user*, *@group*, *@desc*, *@time*\n` +
        `> Ejemplo: *${usedPrefix}setwelcome ¡Hola @user! Bienvenid@ a @group (@time)*`
      );
    }

    saveGroupAlertConfig(chat, { welcomeText: arg });
    return melody.reply("🌸 Mensaje de bienvenida guardado correctamente.");
  }
};
