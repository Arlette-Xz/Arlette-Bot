import {
  getGroupAlertConfig,
  renderAlertTemplate,
  resolveAlertImageUrl,
  resolveParticipantTag
} from "#alerts";
import { getCachedGroupMetadata } from "#client";

export default {
  command: ["testwelcome"],
  description: "Prueba el mensaje de bienvenida con tu foto y datos del grupo.",
  example: "testwelcome",
  admin: true,
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("🎀 Este comando solo funciona en grupos.");
    }

    const config = getGroupAlertConfig(chat);
    let groupName = "este grupo";
    let desc = "Sin descripción";
    try {
      const meta = await getCachedGroupMetadata(sock, chat);
      if (meta?.subject) groupName = meta.subject;
      if (meta?.desc && meta.desc.trim()) desc = meta.desc.trim();
    } catch {}

    const senderCandidate =
      melody.senderJid || melody.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const { jid, tag } = await resolveParticipantTag(sock, chat, senderCandidate);
    const caption = renderAlertTemplate(config.welcomeText, {
      userTag: tag,
      groupName,
      desc
    });
    const imageUrl = await resolveAlertImageUrl(sock, chat, jid);

    await sock.sendMessage(
      chat,
      {
        image: { url: imageUrl },
        caption,
        mentions: jid ? [jid] : []
      },
      msg ? { quoted: msg } : undefined
    );
  }
};
