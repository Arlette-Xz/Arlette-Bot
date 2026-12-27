import { UserJid, isLidUser, normalizeNumber } from "#helper";
import type { Command, Context } from "#context";

interface CountryCode {
  name: string;
  code: string;
  phoneCode: string;
  flagEmoji: string;
}

const FLAGS_URL =
  "https://gist.githubusercontent.com/gugazimmermann/6b046821c7c695270d4dee7acb6fa924/raw/b431ac7642ca76e16620fa172c77ec97ff21dada/phone-code-es.json";

const DO_AREA_CODES = new Set(["809", "829", "849"]);

const CA_AREA_CODES = new Set([
  "204", "226", "236", "249", "250", "263", "289", "306", "343", "354",
  "365", "367", "368", "403", "416", "418", "428", "431", "437", "438",
  "450", "468", "474", "506", "514", "519", "548", "579", "581", "584",
  "587", "604", "613", "639", "647", "672", "683", "705", "709", "742",
  "753", "778", "780", "782", "807", "819", "825", "867", "873", "879",
  "902", "905"
]);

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

function getFlagFromPhone(
  phone: string,
  prefixes: Array<{ prefix: string; flag: string }>
): string {
  if (!phone) return "🌏";

  if (phone.startsWith("1") && phone.length >= 11) {
    const area = phone.slice(1, 4);
    if (DO_AREA_CODES.has(area)) return "🇩🇴";
    if (CA_AREA_CODES.has(area)) return "🇨🇦";
    return "🇺🇸";
  }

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
    const customMsg = text?.trim() || "¡atención todos!";
    const prefixes = await getPrefixes();

    const resolvedList = await Promise.all(
      participants.map(async (p: any) => {
        const rawId = String(p.id || "");
        const directPn = String(p.phoneNumber || "");
        let mentionJid = rawId;
        let phone = "";

        if (directPn && !isLidUser(directPn)) {
          phone = normalizeNumber(directPn);
          mentionJid = directPn;
        } else if (isLidUser(rawId)) {
          const resolved = await UserJid(sock, chat, rawId).catch(() => ({ pn: "", lid: rawId }));
          const pnKnown =
            Boolean(resolved.pn) && normalizeNumber(resolved.pn) !== normalizeNumber(rawId);
          if (pnKnown) {
            phone = normalizeNumber(resolved.pn);
            mentionJid = resolved.pn;
          }
        } else {
          phone = normalizeNumber(rawId);
        }

        const flag = getFlagFromPhone(phone, prefixes);
        const label = phone || rawId.split("@")[0];
        return { mentionJid, line: `⃞̨࣪▒ ${flag}̨ᩧ @${label}` };
      })
    );

    const mentions = resolvedList.map((r) => r.mentionJid).filter(Boolean);
    const list = resolvedList.map((r) => r.line).join("\n");

    const header =
      `   ⌗ 📢 ׂ̼⃨ ⋮ *INVOCANDO AL GRUPO*\n` +
      `   ⌗ 🌸 ׂ̼⃨ ⋮ *${groupMetadata?.subject || "Grupo"}*\n\n` +
      `> 💬 ${customMsg}\n`;

    await sock.sendMessage(chat, { text: `${header}\n${list}`, mentions }, { quoted: msg });
  }
} satisfies Command;
