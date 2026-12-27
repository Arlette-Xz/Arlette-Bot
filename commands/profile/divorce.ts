import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

export default {
  command: ["divorce", "divorcio", "divorciar", "divorciarse"],
  description: "Divórciate de tu pareja actual.",
  example: "divorce",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const senderUser = db.getUser(userKey);
    if (!senderUser.marriedTo) {
      return ctx.reply("🎀 No estás casado con nadie actualmente.");
    }

    const partnerUser = db.getUser(senderUser.marriedTo);
    const partnerName = partnerUser.pushName || "Usuario";
    const senderName = senderUser.pushName || msg?.pushName || "Usuario";
    const partnerId = db.clearMarriage(userKey);

    const text =
      `   ⌗ 💔 ׂ̼⃨ ⋮ *DIVORCIO*\n\n` +
      `🕊️ *${senderName}* y *${partnerName}* ahora están divorciados.`;

    return sock.sendMessage(
      chat,
      { text, mentions: [userKey, partnerId].filter(Boolean) },
      { quoted: msg }
    );
  }
};
