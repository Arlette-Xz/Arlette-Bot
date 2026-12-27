import { updateAlertAudioFromContext } from "#alerts";

export default {
  command: ["setwelcomeaudio", "audiowelcome"],
  description: "Configura, cambia o quita el audio de bienvenida del grupo.",
  example: "setwelcomeaudio",
  admin: true,
  async execute(melody: any) {
    const { chat, text, msg, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    try {
      const status = await updateAlertAudioFromContext(chat, "welcome", { text, msg });
      if (status === "removed") {
        return melody.reply("🌸 Audio de bienvenida borrado.");
      }
      if (status === "changed") {
        return melody.reply("🌸 Se cambió el audio de bienvenida.");
      }
      if (status === "saved") {
        return melody.reply("🌸 Se guardó el audio de bienvenida.");
      }
      return melody.reply(
        `✨️ Responde a un audio o usa *${usedPrefix}setwelcomeaudio del* / *delete* / *borrar* / *off*.`
      );
    } catch {
      return melody.reply("No pude procesar el audio.");
    }
  }
};
