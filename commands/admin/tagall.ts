import { normalizeNumber } from "#helper";
import type { Command, Context } from "#context";

interface CountryCode {
  name: string;
  code: string;
  phoneCode: string;
  flagEmoji: string;
}

const FLAGS_URL =
  "https://gist.githubusercontent.com/gugazimmermann/6b046821c7c695270d4dee7acb6fa924/raw/b431ac7642ca76e16620fa172c77ec97ff21dada/phone-code-es.json";

let cachedPrefixes: Array<{ prefix: string; flag: string }> | null = null;

async function getPrefixes(): Promise<Array<{ prefix: string; flag: string }>> {
  if (cachedPrefixes) return cachedPrefixes;
  try {
    const res = await fetch(FLAGS_URL);
    if (!res.ok) return [];
    const data = (await res.json()) as CountryCode[];
    cachedPrefixes = data
      .map((c) => ({
        prefix: String(c.phoneCode || "").replace(/\D/g, ""),
        flag: c.flagEmoji || "🌏"
      }))
      .filter((c) => c.prefix.length > 0)
      .sort((a, b) => b.prefix.length - a.prefix.length);
    return cachedPrefixes;
  } catch {
    return [];
  }
}

function getFlagForParticipant(
  jid: string,
  phone: string,
  prefixes: Array<{ prefix: string; flag: string }>
): string {
  if (!jid || jid.endsWith("@lid") || !phone) return "🌏";
  const match = prefixes.find((p) => phone.startsWith(p.prefix));
  return match ? match.flag : "🌏";
}

export default {
  command: ["tagall", "todos", "invocar", "mentionall"],
  description: "Menciona a todos los miembros del grupo con su bandera (solo administradores).",
  example: "tagall Reunión ahora",
  admin: true,
  async execute(ctx: Context) {
    const { client: sock, chat, msg, groupMetadata, text } = ctx;

    const participants = groupMetadata?.participants || [];
    const mentions = participants.map((p) => p.id).filter(Boolean);
    const customMsg = text?.trim() || "¡atención todos!";
    const prefixes = await getPrefixes();

    const header =
      `   ⌗ 📢 ׂ̼⃨ ⋮ *INVOCANDO AL GRUPO*\n` +
      `   ⌗ 🌸 ׂ̼⃨ ⋮ *${groupMetadata?.subject || "Grupo"}*\n\n` +
      `> 💬 ${customMsg}\n`;

    const list = participants
      .map((p) => {
        const jid = String(p.id || "");
        const num = normalizeNumber(jid);
        const flag = getFlagForParticipant(jid, num, prefixes);
        return `⃞̨࣪▒ ${flag}̨ᩧ @${num || jid.split("@")[0]}`;
      })
      .join("\n");

    await sock.sendMessage(chat, { text: `${header}\n${list}`, mentions }, { quoted: msg });
  }
} satisfies Command;
