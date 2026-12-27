import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { listUserPacks } from "#stickers";

export default {
  command: ["stickerpacks", "packlist"],
  description: "Lista de tus paquetes de stickers.",
  example: "stickerpacks",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;
    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const packs = listUserPacks(userKey);
    if (!packs.length) {
      return ctx.reply(`🎀 No tienes paquetes creados. Usa *${usedPrefix}newpack Nombre*.`);
    }

    const lines = packs.map((p, i) => {
      const fav = p.favorite ? " ⭐" : "";
      const vis = p.isPrivate ? " 🔒" : " 🌐";
      return `${i + 1}. *${p.name}* (\`${p.code}\`)${fav}${vis} — ${p.stickers.length} stickers`;
    });

    return ctx.reply(`🌸 *Tus Paquetes de Stickers*\n\n${lines.join("\n")}`);
  }
};
