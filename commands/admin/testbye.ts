import {
  getGroupAlertConfig,
  renderAlertTemplate,
  resolveParticipantTag
} from "#alerts";
import { getCachedGroupMetadata } from "#client";

export default {
  command: ["testbye"],
  description: "Prueba el mensaje de despedida con los datos del grupo.",
  example: "testbye",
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
    const text = renderAlertTemplate(config.byeText, {
      userTag: tag,
      groupName,
      desc
    });

    await sock.sendMessage(
      chat,
      {
        text,
        mentions: jid ? [jid] : []
      },
      msg ? { quoted: msg } : undefined
    );
  }
};
