import { db } from "#db";
import { normalizeNumber, UserJid, unwrapMessage } from "#helper";

export const SHOP_ITEMS = [
  { id: "cupcake", name: "🧁 Cupcake", price: 250 },
  { id: "bouquet", name: "💐 Ramo de flores", price: 600 },
  { id: "plushie", name: "🧸 Peluche", price: 1_200 },
  { id: "crown", name: "👑 Corona", price: 5_000 }
] as const;

export function formatCoins(amount: number): string {
  return Math.floor(amount).toLocaleString("es-MX");
}

export function title(text: string): string {
  return `   ⌗ 🍰 ׂ̼⃨ ⋮ *${text.toUpperCase()}*`;
}

export function parseAmount(input: string | undefined, balance: number, allowAll = false): number | null {
  const value = String(input || "").trim().toLowerCase();
  if (allowAll && ["all", "todo", "toda"].includes(value)) return balance;
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1_000_000_000) return null;
  return amount;
}

export async function resolveEconomyTarget(
  ctx: Context,
  argument?: string
): Promise<{ id: string; name: string; mention: string } | null> {
  const raw = unwrapMessage(ctx.msg?.message);
  const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
  let candidate: string | undefined =
    contextInfo?.mentionedJid?.[0] || contextInfo?.participant || undefined;

  if (!candidate && argument) {
    const number = normalizeNumber(argument);
    if (number.length >= 7) candidate = `${number}@s.whatsapp.net`;
  }

  if (!candidate) {
    const id = ctx.senderJid;
    const user = db.getUser(id);
    return { id, name: user.pushName || "Usuario", mention: id };
  }

  const resolved = await UserJid(ctx.client, ctx.chat, candidate);
  const id = resolved.pn || resolved.lid || candidate;
  const user = db.getUser(id, { number: resolved.number, lid: resolved.lid });
  const name =
    user.pushName && user.pushName !== "Usuario"
      ? user.pushName
      : resolved.number || candidate.split("@")[0] || "Usuario";

  return { id, name, mention: resolved.pn || candidate };
}

export function remainingTime(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h ${rest} min` : `${minutes} min`;
}
