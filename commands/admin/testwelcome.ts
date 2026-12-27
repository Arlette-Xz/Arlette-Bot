import { getGroupAlertConfig, renderAlertTemplate, sendAlertAudioIfConfigured } from "#alerts";
import { getCachedGroupMetadata } from "#client";

const DEFAULT_IMG = "https://cdn.ryuzei.xyz/files/3804il4b.jpeg";

export default {
  command: ["testwelcome"],
  description: "Prueba la bienvenida del grupo.",
  admin: true,
  async execute(melody: any) {
    const sock = melody.client || melody.sock || melody.conn || melody;
    const { chat, msg } = melody;

    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("Este comando solo funciona en grupos.");
    }

    const contextInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const mentioned = contextInfo?.mentionedJid?.[0];
    const quoted = contextInfo?.participant;
    const target = mentioned || quoted || melody.senderJid || melody.sender;

    const config = getGroupAlertConfig(chat);
    const meta = await getCachedGroupMetadata(sock, chat).catch(() => null);
    const groupName = meta?.subject || "Grupo";
    const desc = meta?.desc?.trim() || "No le pusieron ni madres de descripción 🙄";
    const count = Array.isArray(meta?.participants) ? meta.participants.length : 0;

    const userTag = `@${target.split("@")[0]}`;
    const caption = renderAlertTemplate(config.welcomeText, {
      userTag,
      groupName,
      desc,
      count
    });

    let ppUrl = DEFAULT_IMG;
    try {
      ppUrl = await sock.profilePictureUrl(target, "image");
    } catch {
      try {
        ppUrl = await sock.profilePictureUrl(chat, "image");
      } catch {
        ppUrl = DEFAULT_IMG;
      }
    }

    await sock.sendMessage(
      chat,
      {
        image: { url: ppUrl },
        caption,
        mentions: [target]
      },
      { quoted: msg }
    );

    if (config.welcomeAudioBase64) {
      await sendAlertAudioIfConfigured(sock, chat, config.welcomeAudioBase64);
    }
  }
};
