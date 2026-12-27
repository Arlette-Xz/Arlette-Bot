import { getGroupAlertConfig, renderAlertTemplate, sendAlertAudioIfConfigured } from "#alerts";
import { getCachedGroupMetadata } from "#client";

const DEFAULT_IMG = "https://cdn.ryuzei.xyz/files/3804il4b.jpeg";

export default {
  command: ["testwelcome"],
  description: "Prueba la bienvenida del grupo.",
  admin: true,
  async execute(melody: any) {
    const sock = melody.sock || melody.conn || melody.client || melody;
    const { chat, sender, msg } = melody;

    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const config = getGroupAlertConfig(chat);
    const meta = await getCachedGroupMetadata(sock, chat).catch(() => null);
    const groupName = meta?.subject || "Grupo";
    const desc = meta?.desc?.trim() || "No le pusieron ni madres de descripción 🙄";
    const count = Array.isArray(meta?.participants) ? meta.participants.length : 0;

    const userTag = `@${sender.split("@")[0]}`;
    const caption = renderAlertTemplate(config.welcomeText, {
      userTag,
      groupName,
      desc,
      count
    });

    const imageUrl =
      (await sock.profilePictureUrl(sender, "image").catch(() => null)) ||
      (await sock.profilePictureUrl(chat, "image").catch(() => null)) ||
      DEFAULT_IMG;

    await sock.sendMessage(
      chat,
      {
        image: { url: imageUrl },
        caption,
        mentions: [sender]
      },
      { quoted: msg }
    );

    if (config.welcomeAudioBase64) {
      await sendAlertAudioIfConfigured(sock, chat, config.welcomeAudioBase64);
    }
  }
};
