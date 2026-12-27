import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { listUserPacks } from "#stickers";

export default {
  command: ["stickerpacks", "packlist"],
  description: "Lista de tus paquetes de stickers.",
  example: "stickerpacks",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix, settings } = ctx;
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

    const stickerTotal = packs.reduce((total, pack) => total + pack.stickers.length, 0);
    const lines = [
      "   ⌗ 🧸 ׂ̼⃨ ⋮ *COLECCIÓN DE STICKERS*",
      "",
      `⃞̨࣪▒ 📦̨ᩧ 𝗣𝖺𝗊𝗎𝖾𝗍𝖾𝗌 : *${packs.length}*`,
      `⃞̨࣪▒ 🎀̨ᩧ 𝗦𝗍𝗂𝖼𝗄𝖾𝗋𝗌 : *${stickerTotal}*`,
      ""
    ];

    packs.forEach((pack, index) => {
      const favorite = pack.favorite ? "⭐ Favorito" : "";
      const visibility = pack.isPrivate ? "🔒 Privado" : "🌐 Público";
      lines.push(
        `⃞̨࣪▒ ${String(index + 1).padStart(2, "0")} · *${pack.name}*`,
        `   ├ Código : \`${pack.code}\``,
        `   └ ${pack.stickers.length} stickers · ${visibility}${favorite ? ` · ${favorite}` : ""}`,
        ""
      );
    });

    lines.push(`> ${settings?.name || "Arlette-Bot"}`);
    const caption = lines.join("\n");
    const banner = settings?.banner;

    if (banner) {
      try {
        await sock.sendMessage(chat, { image: { url: banner }, caption }, { quoted: msg });
        return;
      } catch (error) {
        console.error("No se pudo enviar la tarjeta de paquetes:", error);
      }
    }

    return ctx.reply(caption);
  }
};
