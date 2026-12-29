import { db } from "#db";

export default {
  command: ["afk", "ausente"],
  description: "Activa tu estado AFK con un motivo opcional.",
  example: "afk durmiendo",
  async execute(melody: any) {
    const { client: sock, chat, msg, text, senderJid } = melody;
    const rawSender = msg?.key?.participant || senderJid;
    const cleanSender = rawSender.split(":")[0];
    const reason = (text || "").trim() || "Sin motivo especificado";

    const anyDb = db as any;
    if (!anyDb.afk) anyDb.afk = new Map<string, { reason: string; since: number; jid: string }>();

    const entry = {
      reason,
      since: Date.now(),
      jid: senderJid || rawSender
    };

    anyDb.afk.set(cleanSender, entry);
    anyDb.afk.set(rawSender, entry);

    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ @${entry.jid.split("@")[0]} ahora está \`𝗔𝗙𝗞\`.\n> 🦢 Motivo: ${reason}`,
        mentions: [entry.jid]
      },
      { quoted: msg }
    );
  }
};
