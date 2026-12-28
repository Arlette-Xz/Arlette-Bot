export default {
  command: ["open", "abrir"],
  description: "Abre el grupo para que todos los participantes puedan escribir.",
  example: "open",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg, groupMetadata } = melody;

    if (!groupMetadata?.announce) {
      return melody.reply("݃ㅤ읬ㅤׅㅤ🦢ึ̫ㅤׁ El grupo ya estaba *abierto*.");
    }

    await sock.groupSettingUpdate(chat, "not_announcement");
    await sock.sendMessage(chat, {
      react: { text: "✅", key: msg.key }
    });
  }
};
