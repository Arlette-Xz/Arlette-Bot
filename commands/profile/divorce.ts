import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const store = ((globalThis as any).__arletteMarryStore ??= {
  pendingProposals: [] as any[],
  marriages: new Map<string, any>()
});

const pendingProposals: any[] = store.pendingProposals;
const marriages: Map<string, any> = store.marriages;

async function getDisplayName(
  sock: any,
  chat: string,
  candidate: string
): Promise<{ key: string; allKeys: string[]; name: string; mention: string }> {
  const resolved = await UserJid(sock, chat, candidate);
  const candidateIsLid = isLidUser(candidate);
  const resolvedPnIsKnown =
    Boolean(resolved.pn) &&
    (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(candidate));

  const jid = resolved.lid || (candidateIsLid ? candidate : resolved.pn || candidate);
  const phone = resolvedPnIsKnown
    ? normalizeNumber(resolved.pn)
    : candidateIsLid
      ? ""
      : normalizeNumber(candidate);

  const key = phone || resolved.lid || jid;
  const allKeys = Array.from(
    new Set([key, resolved.pn, resolved.lid, candidate].filter(Boolean) as string[])
  );

  let storedName = "";
  for (const id of allKeys) {
    if (!db.hasUser(id)) continue;
    const n = String(db.getUser(id).pushName || "").trim().replace(/^@+/, "");
    if (n && n !== "Usuario") {
      storedName = n;
      break;
    }
  }

  let username = "";
  if (!storedName && typeof sock.fetchUsernames === "function") {
    try {
      const list = await Promise.race([
        sock.fetchUsernames(resolved.lid || jid),
        new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 1500))
      ]);
      username = list?.find((e) => e?.username)?.username || "";
    } catch {}
  }

  const name = storedName || (username ? username.replace(/^@+/, "") : "") || phone || "Usuario";
  const mention = resolvedPnIsKnown ? resolved.pn : jid;

  return { key, allKeys, name, mention };
}

function pruneExpiredProposals() {
  const now = Date.now();
  for (let i = pendingProposals.length - 1; i >= 0; i--) {
    if (pendingProposals[i].expiresAt <= now) {
      pendingProposals.splice(i, 1);
    }
  }
}

function findMarriage(keys: string[]) {
  for (const k of keys) {
    const m = marriages.get(k);
    if (m) return m;
  }
  return null;
}

function deleteMarriage(keys: string[]) {
  for (const k of keys) {
    marriages.delete(k);
  }
}

export default {
  command: ["divorce", "divorcio", "divorciar", "divorciarse"],
  description: "Divórciate de tu pareja actual.",
  example: "divorce",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;

    pruneExpiredProposals();

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const senderInfo = await getDisplayName(sock, chat, senderCandidate);

    const current = findMarriage(senderInfo.allKeys);
    if (!current) {
      return ctx.reply("🎀 No estás casado con nadie actualmente.");
    }

    deleteMarriage(senderInfo.allKeys);
    deleteMarriage(current.partnerKeys);

    const text =
      `   ⌗ 💔 ׂ̼⃨ ⋮ *DIVORCIO*\n\n` +
      `🕊️ *${senderInfo.name}* y *${current.partnerName}* ahora están divorciados.`;

    return sock.sendMessage(
      chat,
      { text, mentions: [senderInfo.mention, current.partnerMention] },
      { quoted: msg }
    );
  }
};
