import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { db } from "#db";

const pendingProposals = new Map<string, string>();
const marriages = new Map<string, { partner: string; date: number }>();

async function getDisplayName(sock: any, chat: string, candidate: string): Promise<{ jid: string; name: string; mention: string }> {
  const resolved = await UserJid(sock, chat, candidate);
  const candidateIsLid = isLidUser(candidate);
  const resolvedPnIsKnown =
    Boolean(resolved.pn) &&
    (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(candidate));

  const jid = resolved.lid || (candidateIsLid ? candidate : resolved.pn || candidate);
  const userIds = Array.from(new Set([resolved.pn, resolved.lid, candidate].filter(Boolean) as string[]));

  let storedName = "";
  for (const id of userIds) {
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

  const phone = resolvedPnIsKnown
    ? normalizeNumber(resolved.pn)
    : candidateIsLid
      ? ""
      : normalizeNumber(candidate);

  const name = storedName || (username ? username.replace(/^@+/, "") : "") || phone || "Usuario";
  const mention = resolvedPnIsKnown ? resolved.pn : jid;

  return { jid, name, mention };
}

export default {
  command: ["marry", "casar", "casarse"],
  description: "Propón matrimonio a otro usuario; ambos deben usar .marry para casarse.",
  example: "marry @usuario",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const mentionedJid = contextInfo?.mentionedJid?.[0];
    const quotedSender = contextInfo?.participant;
    const argument = ctx.args?.[0];

    let targetCandidate = mentionedJid || quotedSender || null;
    if (!targetCandidate && argument && !argument.startsWith("@")) {
      const number = normalizeNumber(argument);
      if (number) targetCandidate = `${number}@s.whatsapp.net`;
    }

    if (!targetCandidate) {
      return ctx.reply(
        `🎀 Menciona a alguien o responde a su mensaje para proponerle matrimonio.\n> Ejemplo: *${usedPrefix}marry @usuario*`
      );
    }

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const senderInfo = await getDisplayName(sock, chat, senderCandidate);
    const targetInfo = await getDisplayName(sock, chat, targetCandidate);

    const isSelf =
      senderInfo.jid === targetInfo.jid ||
      senderInfo.mention === targetInfo.mention ||
      normalizeNumber(senderInfo.mention) === normalizeNumber(targetInfo.mention);

    if (isSelf) {
      return ctx.reply("🎀 No puedes casarte contigo mismo.");
    }

    const senderMarriage = marriages.get(senderInfo.jid);
    if (senderMarriage) {
      return ctx.reply("💍 Ya estás casado con alguien más.");
    }

    const targetMarriage = marriages.get(targetInfo.jid);
    if (targetMarriage) {
      return ctx.reply(`💍 *${targetInfo.name}* ya está casado con alguien más.`);
    }

    const proposalFromTarget = pendingProposals.get(targetInfo.jid);
    if (proposalFromTarget === senderInfo.jid) {
      pendingProposals.delete(targetInfo.jid);
      pendingProposals.delete(senderInfo.jid);

      const now = Date.now();
      marriages.set(senderInfo.jid, { partner: targetInfo.jid, date: now });
      marriages.set(targetInfo.jid, { partner: senderInfo.jid, date: now });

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

    pendingProposals.set(senderInfo.jid, targetInfo.jid);

    const text =
      `   ⌗ 💌 ׂ̼⃨ ⋮ *PROPUESTA DE MATRIMONIO*\n\n` +
      `🌸 *${senderInfo.name}* le propuso matrimonio a *${targetInfo.name}*.\n` +
      `> Para aceptar, *${targetInfo.name}* debe escribir *${usedPrefix}marry* mencionando o respondiendo a *${senderInfo.name}*.`;

    return sock.sendMessage(
      chat,
      { text, mentions: [senderInfo.mention, targetInfo.mention] },
      { quoted: msg }
    );
  }
};
