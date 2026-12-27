import { updateAlertAudioFromContext } from "#alerts";

export default {
  command: ["setbyeaudio", "audiobye"],
  description: "Configura, cambia o quita el audio de despedida del grupo.",
  example: "setbyeaudio",
  admin: true,
  async execute(melody: any) {
    const { chat, text, msg, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    try {
      const status = await updateAlertAudioFromContext(chat, "bye", { text, msg });
      if (status === "removed") {
        return melody.reply("🌷 Audio de despedida borrado.");
      }
      if (status === "changed") {
        return melody.reply("🌷 Se cambió el audio de despedida.");
      }
      if (status === "saved") {
        return melody.reply("🌷 Se guardó el audio de despedida.");
      }
      return melody.reply(
        `✨️ Responde a un audio o usa *${usedPrefix}setbyeaudio del* / *delete* / *borrar* / *off*.`
      );
    } catch {
      return melody.reply("No pude procesar el audio.");
    }
  }
};
