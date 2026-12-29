export default {
  command: ["revoke", "resetlink", "restablecer"],
  description: "Restablece el enlace del grupo.",
  example: "revoke",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat } = melody;
    try {
      const newCode = await sock.groupRevokeInvite(chat);
      return melody.reply(`🪞 \`𝗡uevo enlace:\` https://chat.whatsapp.com/${newCode}`);
    } catch {
      return melody.reply(`🪞 No pude restablecer el enlace.`);
    }
  }
};
