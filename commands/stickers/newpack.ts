import { UserJid, isLidUser, normalizeNumber } from "#helper";
import {
  findPackByNameOrCode,
  generatePackCode,
  normalizePackKey,
  saveUserPack
} from "#stickers";

export default {
  command: ["newpack", "newstickerpack"],
  description: "Crea un nuevo paquete de stickers.",
  example: "newpack Mi Pack",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = ctx;
    const name = (text || "").trim();
    if (!name) {
      return ctx.reply(`🎀 Escribe el nombre del paquete: *${usedPrefix}newpack Nombre*`);
    }

    const senderCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) && (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    if (findPackByNameOrCode(userKey, name)) {
      return ctx.reply(`🎀 Ya tienes un paquete llamado *${name}*.`);
    }

    const botName = settings?.name || "Arlette-Bot";
    const pack = {
      code: generatePackCode(),
      packKey: normalizePackKey(name),
      name,
      description: `Pack creado por ${botName}`,
      isPrivate: false,
      favorite: false,
      stickers: [],
      updatedAt: Date.now()
    };
    saveUserPack(userKey, pack);

    return ctx.reply(
      `🌸 Paquete *${pack.name}* creado.\n` +
      `> Código: *${pack.code}*\n` +
      `> Agrega stickers respondiendo con: *${usedPrefix}stickeradd ${pack.name}*`
    );
  }
};
