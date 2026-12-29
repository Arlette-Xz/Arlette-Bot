import { db } from "#db";
import { resolveParticipantTag } from "#alerts";
import { cleanDeviceSuffix } from "#helper";

export default {
  command: ["afk", "ausente"],
  description: "Activa tu estado AFK con un motivo opcional.",
  example: "afk durmiendo",
  async execute(melody: any) {
    const { client: sock, chat, msg, text, senderJid } = melody;
    const rawSender = msg?.key?.participant || senderJid;
    const cleanSender = cleanDeviceSuffix(rawSender);
    const { jid, tag } = await resolveParticipantTag(sock, chat, rawSender);
    const reason = (text || "").trim() || "Sin motivo especificado";

    const anyDb = db as any;
    if (!anyDb.afk) anyDb.afk = new Map<string, { reason: string; since: number; jid: string; tag: string }>();

    const entry = {
      reason,
      since: Date.now(),
      jid,
      tag
    };

    anyDb.afk.set(cleanSender, entry);
    anyDb.afk.set(rawSender, entry);
    if (jid) anyDb.afk.set(cleanDeviceSuffix(jid), entry);

    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ ${tag} ahora está \`𝗔𝗙𝗞\`.\n> 🦢 Motivo: ${reason}`,
        mentions: jid ? [jid] : []
      },
      { quoted: msg }
    );
  }
};
