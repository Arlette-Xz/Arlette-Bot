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
  command: ["warns", "advertencias", "listwarn"],
  description: "Muestra las advertencias de un miembro del grupo.",
  example: "warns @usuario",
  async execute(melody: any) {
    const { client: sock, chat, msg, senderJid } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant || msg?.key?.participant || senderJid;

    const maxWarns = getWarnLimit(chat);
    const { jid, tag } = await resolveParticipantTag(sock, chat, target);
    const userKey = jid || target.split(":")[0];
    const { warns, reasons } = db.getWarns(chat, userKey);
    const countText = maxWarns > 0 ? `${warns}/${maxWarns}` : `${warns}`;

    if (warns <= 0) {
      return sock.sendMessage(
        chat,
        {
          text: `ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ ${tag} no tiene advertencias (\`${countText}\`).`,
          mentions: jid ? [jid] : [target]
        },
        { quoted: msg }
      );
    }

    const mentions = new Set<string>();
    if (jid) mentions.add(jid);
    else mentions.add(target);

    const blocks = reasons.map((entry, i) => {
      if (typeof entry === "string") {
        return (
          `> 🩰 *Advertencia #${i + 1}*\n` +
          `> 🦢 Motivo: ${entry}\n` +
          `> 🪞 Fecha: Sin registro`
        );
      }

      if (entry.byJid) mentions.add(entry.byJid);
      return (
        `> 🩰 *Advertencia #${i + 1}*\n` +
        `> 🦢 Motivo: ${entry.reason}\n` +
        `> 🪞 Fecha: ${entry.date}\n` +
        `> 🫧 Por: ${entry.by}`
      );
    });

    await sock.sendMessage(
      chat,
      {
        text:
          `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Advertencias de ${tag} (\`${countText}\`).\n\n` +
          blocks.join("\n\n"),
        mentions: Array.from(mentions)
      },
      { quoted: msg }
    );
  }
};
