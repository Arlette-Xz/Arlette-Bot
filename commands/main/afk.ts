import { db } from "#db";
import { UserJid, cleanDeviceSuffix, lidCache } from "#helper";

export default {
  command: ["afk", "ausente"],
  description: "Activa tu estado AFK con un motivo opcional.",
  example: "afk durmiendo",
  async execute(melody: any) {
    const { client: sock, chat, msg, text, senderJid } = melody;
    const rawSender = msg?.key?.participant || senderJid;
    const cleanSender = cleanDeviceSuffix(rawSender);

    let realJid = senderJid && !senderJid.endsWith("@lid")
      ? cleanDeviceSuffix(senderJid)
      : "";

    if (!realJid) {
      const cached = lidCache.get(cleanSender);
      if (cached && !cached.endsWith("@lid")) {
        realJid = cleanDeviceSuffix(cached);
      } else {
        const resolved = await UserJid(sock, chat, rawSender).catch(() => null);
        realJid = resolved?.pn && !resolved.pn.endsWith("@lid")
          ? cleanDeviceSuffix(resolved.pn)
          : `${resolved?.number || cleanSender.split("@")[0]}@s.whatsapp.net`;
      }
    }

    const reason = (text || "").trim() || "Sin motivo especificado";

    const anyDb = db as any;
    if (!anyDb.afk) anyDb.afk = new Map<string, { reason: string; since: number; jid: string }>();

    const entry = {
      reason,
      since: Date.now(),
      jid: realJid
    };

    anyDb.afk.set(cleanSender, entry);
    anyDb.afk.set(rawSender, entry);
    anyDb.afk.set(realJid, entry);

    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ @${realJid.split("@")[0]} ahora está \`𝗔𝗙𝗞\`.\n> 🦢 Motivo: ${reason}`,
        mentions: [realJid]
      },
      { quoted: msg }
    );
  }
};
