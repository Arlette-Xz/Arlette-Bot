import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { db } from "#db";

const PROPOSAL_TTL = 4 * 60 * 60 * 1000;

interface Proposal {
  fromKeys: string[];
  toKeys: string[];
  fromName: string;
  toName: string;
  fromMention: string;
  toMention: string;
  expiresAt: number;
}

interface Marriage {
  partnerKeys: string[];
  partnerName: string;
  partnerMention: string;
  date: number;
}

const pendingProposals: Proposal[] = [];
const marriages = new Map<string, Marriage>();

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

function findMarriage(keys: string[]): Marriage | null {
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

function sameUser(keysA: string[], keysB: string[]): boolean {
  return keysA.some((k) => keysB.includes(k));
}

function removeProposalsFor(keys: string[]) {
  for (let i = pendingProposals.length - 1; i >= 0; i--) {
    const p = pendingProposals[i];
    if (sameUser(p.fromKeys, keys) || sameUser(p.toKeys, keys)) {
      pendingProposals.splice(i, 1);
    }
  }
}

export default {
  command: ["marry", "casar", "casarse", "divorce", "divorcio", "divorciar", "divorciarse"],
  description: "Propón matrimonio (expira en 4h) o divorciate de tu pareja.",
  example: "marry @usuario",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;

    pruneExpiredProposals();

    const raw = unwrapMessage(msg?.message);
    const bodyText = (
      raw?.conversation ||
      raw?.extendedTextMessage?.text ||
      raw?.imageMessage?.caption ||
      ""
    ).trim();
    const invoked = bodyText.split(/\s+/)[0]?.slice(usedPrefix.length).toLowerCase() || "";
    const isDivorce = ["divorce", "divorcio", "divorciar", "divorciarse"].includes(invoked);

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const senderInfo = await getDisplayName(sock, chat, senderCandidate);

    if (isDivorce) {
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

    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const mentionedJid = contextInfo?.mentionedJid?.[0];
    const quotedSender = contextInfo?.participant;
    const argument = ctx.args?.[0];

    let targetCandidate = mentionedJid || quotedSender || null;
    if (!targetCandidate && argument && !argument.startsWith("@")) {
      const number = normalizeNumber(argument);
      if (number) targetCandidate = `${number}@s.whatsapp.net`;
    }

    const senderMarriage = findMarriage(senderInfo.allKeys);
    if (senderMarriage) {
      return ctx.reply(
        `💍 Ya estás casado con *${senderMarriage.partnerName}*.\n> Usa *${usedPrefix}divorce* si deseas separarte.`
      );
    }

    if (!targetCandidate) {
      const incomingIndex = pendingProposals.findIndex((p) => sameUser(p.toKeys, senderInfo.allKeys));
      if (incomingIndex !== -1) {
        const proposal = pendingProposals[incomingIndex];
        removeProposalsFor([...proposal.fromKeys, ...senderInfo.allKeys]);

        const now = Date.now();
        for (const k of senderInfo.allKeys) {
          marriages.set(k, {
            partnerKeys: proposal.fromKeys,
            partnerName: proposal.fromName,
            partnerMention: proposal.fromMention,
            date: now
          });
        }
        for (const k of proposal.fromKeys) {
          marriages.set(k, {
            partnerKeys: senderInfo.allKeys,
            partnerName: senderInfo.name,
            partnerMention: senderInfo.mention,
            date: now
          });
        }

        const fecha = new Date(now).toLocaleDateString("es-MX", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric"
        });

        const text =
          `   ⌗ 💍 ׂ̼⃨ ⋮ *MATRIMONIO*\n\n` +
          `🎀 *${proposal.fromName}* y *${senderInfo.name}* ahora están casados.\n` +
          `> 📅 Fecha: *${fecha}*`;

        return sock.sendMessage(
          chat,
          { text, mentions: [proposal.fromMention, senderInfo.mention] },
          { quoted: msg }
        );
      }

      return ctx.reply(
        `🎀 Menciona a alguien o responde a su mensaje para proponerle matrimonio.\n> Ejemplo: *${usedPrefix}marry @usuario*`
      );
    }

    const targetInfo = await getDisplayName(sock, chat, targetCandidate);

    if (sameUser(senderInfo.allKeys, targetInfo.allKeys)) {
      return ctx.reply("🎀 No puedes casarte contigo mismo.");
    }

    if (findMarriage(targetInfo.allKeys)) {
      return ctx.reply(`💍 *${targetInfo.name}* ya está casado con alguien más.`);
    }

    const matchingProposalIndex = pendingProposals.findIndex(
      (p) => sameUser(p.fromKeys, targetInfo.allKeys) && sameUser(p.toKeys, senderInfo.allKeys)
    );

    if (matchingProposalIndex !== -1) {
      removeProposalsFor([...senderInfo.allKeys, ...targetInfo.allKeys]);

      const now = Date.now();
      for (const k of senderInfo.allKeys) {
        marriages.set(k, {
          partnerKeys: targetInfo.allKeys,
          partnerName: targetInfo.name,
          partnerMention: targetInfo.mention,
          date: now
        });
      }
      for (const k of targetInfo.allKeys) {
        marriages.set(k, {
          partnerKeys: senderInfo.allKeys,
          partnerName: senderInfo.name,
          partnerMention: senderInfo.mention,
          date: now
        });
      }

      const fecha = new Date(now).toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });

      const text =
        `   ⌗ 💍 ׂ̼⃨ ⋮ *MATRIMONIO*\n\n` +
        `🎀 *${senderInfo.name}* y *${targetInfo.name}* ahora están casados.\n` +
        `> 📅 Fecha: *${fecha}*`;

      return sock.sendMessage(
        chat,
        { text, mentions: [senderInfo.mention, targetInfo.mention] },
        { quoted: msg }
      );
    }

    removeProposalsFor(senderInfo.allKeys);
    pendingProposals.push({
      fromKeys: senderInfo.allKeys,
      toKeys: targetInfo.allKeys,
      fromName: senderInfo.name,
      toName: targetInfo.name,
      fromMention: senderInfo.mention,
      toMention: targetInfo.mention,
      expiresAt: Date.now() + PROPOSAL_TTL
    });

    const text =
      `   ⌗ 💌 ׂ̼⃨ ⋮ *PROPUESTA DE MATRIMONIO*\n\n` +
      `🌸 *${senderInfo.name}* le propuso matrimonio a *${targetInfo.name}*.\n` +
      `> Para aceptar, *${targetInfo.name}* debe escribir *${usedPrefix}marry* (expira en 4 horas).`;

    return sock.sendMessage(
      chat,
      { text, mentions: [senderInfo.mention, targetInfo.mention] },
      { quoted: msg }
    );
  }
};
