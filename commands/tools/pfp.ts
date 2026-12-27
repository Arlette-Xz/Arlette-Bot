export default {
  command: ["pfp", "foto", "fotoperfil", "avatar"],
  description: "Obtiene la foto de perfil de un usuario mencionado o citado",
  example: "pfp @usuario",
  async execute(melody) {
    const contextInfo = melody.msg.message?.extendedTextMessage?.contextInfo;
    const mentioned = contextInfo?.mentionedJid?.[0];
    const quoted = contextInfo?.participant;

    const target = mentioned || quoted || melody.senderJid;

    try {
      const ppUrl = await melody.client.profilePictureUrl(target, "image");

      await melody.client.sendMessage(
        melody.chat,
        {
          image: { url: ppUrl },
          caption: `Foto de perfil de @${target.split("@")[0]}`,
          mentions: [target]
        },
        { quoted: melody.msg }
      );
    } catch {
      await melody.reply("Este usuario no tiene foto de perfil o su privacidad impide verla.");
    }
  }
};
