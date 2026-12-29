import { db } from "#db";
import { resolveParticipantTag } from "#alerts";

function getWarnLimit(chat: string): number {
  const eng = (db as any).__engine;
  try {
    const row = eng?.prepare("SELECT warnLimit FROM groups WHERE id = ?").get(chat) as { warnLimit?: number } | undefined;
    return typeof row?.warnLimit === "number" ? row.warnLimit : 3;
  } catch {
    return 3;
  }
}

export default {
  command: ["unwarn", "quitarwarn", "delwarn"],
  description: "Quita una advertencia a un miembro del grupo.",
  example: "unwarn @usuario",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;

    if (!target) {
      return melody.reply(`ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  al  que  deseas  quitar  una  advertencia.`);
    }

    const { jid, tag } = await resolveParticipantTag(sock, chat, target);
    const userKey = jid || target.split(":")[0];
    const current = db.getWarns(chat, userKey);

    if (current.warns <= 0) {
      return melody.reply(`🦢 Ese usuario no tiene advertencias.`);
    }

    const maxWarns = getWarnLimit(chat);
    const { warns } = db.removeWarn(chat, userKey);
    const countText = maxWarns > 0 ? `*${warns}/${maxWarns}*` : `*${warns}*`;

    await sock.sendMessage(
      chat,
      {
        text:
          `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ Se quitó una advertencia a ${tag}.\n` +
          `> 🦢 Advertencias actuales: ${countText}`,
        mentions: jid ? [jid] : [target]
      },
      { quoted: msg }
    );
  }
};
