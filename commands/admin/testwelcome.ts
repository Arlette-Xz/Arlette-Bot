import {
  getGroupAlertConfig,
  renderAlertTemplate,
  resolveAlertImageUrl,
  resolveParticipantTag,
  sendAlertAudioIfConfigured
} from "#alerts";
import { getCachedGroupMetadata } from "#client";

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
    let groupName = "Grupo";
    let desc = "Sin descripción";
    let count = 0;

    try {
      const meta = await getCachedGroupMetadata(sock, chat);
      if (meta?.subject) groupName = meta.subject;
      if (meta?.desc && meta.desc.trim()) desc = meta.desc.trim();
      if (Array.isArray(meta?.participants)) count = meta.participants.length;
    } catch {}

    const { jid, tag } = await resolveParticipantTag(sock, chat, sender);
    const caption = renderAlertTemplate(config.welcomeText, {
      userTag: tag,
      groupName,
      desc,
      count
    });

    const imageUrl = await resolveAlertImageUrl(sock, chat, jid || sender);
    await sock.sendMessage(
      chat,
      {
        image: { url: imageUrl },
        caption,
        mentions: [jid || sender]
      },
      { quoted: msg }
    );

    if (config.welcomeAudioBase64) {
      await sendAlertAudioIfConfigured(sock, chat, config.welcomeAudioBase64);
    }
  }
};
