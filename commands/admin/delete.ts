export default {
  command: ["delete", "del", "borrar"],
  description: "Elimina un mensaje citado.",
  example: "del",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;

    if (!ctx?.stanzaId || !ctx?.participant) {
      return melody.reply(`🌷 \`𝗥esponde\` al mensaje a borrar.`);
    }

    try {
      await sock.sendMessage(chat, {
        delete: { remoteJid: chat, fromMe: false, id: ctx.stanzaId, participant: ctx.participant }
      });
    } catch {
      return melody.reply(`🌷 No pude borrar el mensaje.`);
    }
  }
};
