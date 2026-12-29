export default {
  command: ["link", "enlace"],
  description: "Muestra el enlace del grupo.",
  example: "link",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat } = melody;
    try {
      const code = await sock.groupInviteCode(chat);
      return melody.reply(`🩰 \`𝗘nlace:\` https://chat.whatsapp.com/${code}`);
    } catch {
      return melody.reply(`🩰 No pude obtener el enlace.`);
    }
  }
};
