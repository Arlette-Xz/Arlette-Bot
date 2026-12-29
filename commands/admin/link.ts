export default {
  command: ["link", "enlace"],
  description: "Muestra el enlace del grupo.",
  example: "link",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    try {
      const code = await sock.groupInviteCode(chat);
      const caption = `🩰 \`𝗘nlace:\` https://chat.whatsapp.com/${code}`;

      let ppUrl: string | null = null;
      try {
        ppUrl = await sock.profilePictureUrl(chat, "image");
      } catch {}

      if (ppUrl) {
        return await sock.sendMessage(
          chat,
          { image: { url: ppUrl }, caption },
          { quoted: msg }
        );
      }

      return melody.reply(caption);
    } catch {
      return melody.reply(`🩰 No pude obtener el enlace.`);
    }
  }
};
