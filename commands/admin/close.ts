export default {
  command: ["close", "cerrar"],
  description: "Cierra el grupo para que solo los administradores puedan escribir.",
  example: "close",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg, groupMetadata } = melody;

    if (groupMetadata?.announce) {
      return melody.reply("݃ㅤ읬ㅤׅㅤ🦢ึ̫ㅤׁ El grupo ya estaba *cerrado*.");
    }

    await sock.groupSettingUpdate(chat, "announcement");
    await sock.sendMessage(chat, {
      react: { text: "✅", key: msg.key }
    });
  }
};
