import { db } from "#db";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export default {
  command: ["marryhistory", "historialmarry", "exes", "matrimonios"],
  description: "Muestra el historial de casamientos con nombres y fechas.",
  example: "marryhistory @usuario",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;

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
      targetCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    }

    const resolved = await UserJid(sock, chat, targetCandidate);
    const candidateIsLid = isLidUser(targetCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(targetCandidate));

    const userId = resolvedPnIsKnown
      ? resolved.pn
      : resolved.lid || targetCandidate;

    const user = db.getUser(userId);
    const history = db.getMarriageHistory(userId);

    if (!history.length) {
      return ctx.reply(`🎀 *${user.pushName}* no tiene casamientos registrados.`);
    }

    const lines = history.map((item, i) => {
      const start = formatDate(item.marriedAt);
      const status = item.divorcedAt
        ? `Divorcio: *${formatDate(item.divorcedAt)}*`
        : "Estado: *Casados actualmente*";
      return `${i + 1}. 💍 *${item.partnerName}*\n> 📅 Boda: *${start}* | ${status}`;
    });

    const text =
      `   ⌗ 📜 ׂ̼⃨ ⋮ *HISTORIAL DE CASAMIENTOS*\n` +
      `   ⌗ 🌸 ׂ̼⃨ ⋮ *${user.pushName}*\n\n` +
      `${lines.join("\n\n")}`;

    return sock.sendMessage(chat, { text }, { quoted: msg });
  }
};
