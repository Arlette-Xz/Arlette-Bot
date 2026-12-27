import { downloadContentFromMessage } from "baileys";
import { unwrapMessage, UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const recentGroupStickers: Map<string, Buffer[]> =
  ((globalThis as any).__arletteRecentStickers ??= new Map());

export function cacheGroupSticker(chatJid: string, buf: Buffer): void {
  const list = recentGroupStickers.get(chatJid) || [];
  list.push(buf);
  if (list.length > 20) list.shift();
  recentGroupStickers.set(chatJid, list);
}

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  command: ["spack", "stickerpack", "packsticker"],
  description: "Envía un pack de stickers usando stickerPack de Baileys.",
  example: "spack Mi Pack | Mi Nombre",
  async execute(ctx: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;
    const quotedStk = quotedRaw?.stickerMessage;

    const buffers: Buffer[] = [];

    if (quotedStk) {
      const stream = await downloadContentFromMessage(quotedStk, "sticker");
      const buf = await streamToBuffer(stream);
      buffers.push(buf);
      cacheGroupSticker(chat, buf);
    }

    const cached = recentGroupStickers.get(chat) || [];
    for (let i = 0; i < cached.length && buffers.length < 10; i++) {
      const candidate = cached[i];
      if (!buffers.some((b) => b.equals(candidate))) {
        buffers.push(candidate);
      }
    }

    if (!buffers.length) {
      return ctx.reply(
        `🎀 No hay stickers recientes en este grupo ni respondiste a uno.\n` +
        `> Manda o responde a un sticker y usa *${usedPrefix}spack Nombre | Autor*`
      );
    }

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;
    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;

    const rawArg = (text || "").trim();
    const pipeIdx = rawArg.indexOf("|");
    const packName =
      pipeIdx !== -1
        ? rawArg.slice(0, pipeIdx).trim() || dbUser?.stickerPack || settings?.name || "Arlette-Bot"
        : rawArg || dbUser?.stickerPack || settings?.name || "Arlette-Bot";

    const publisher =
      pipeIdx !== -1
        ? rawArg.slice(pipeIdx + 1).trim() || dbUser?.stickerAuthor || dbUser?.pushName || "Usuario"
        : dbUser?.stickerAuthor || dbUser?.pushName || settings?.name || "Arlette-Bot";

    try {
      await sock.sendMessage(
        chat,
        {
          stickerPack: {
            name: packName,
            publisher,
            description: `Pack creado con ${settings?.name || "Arlette-Bot"}`,
            cover: buffers[0],
            stickers: buffers.map((data) => ({
              data,
              emojis: ["🎀"]
            }))
          }
        },
        { quoted: msg }
      );
    } catch (err) {
      console.error("Error en stickerpack:", err);
      return ctx.reply("🎀 No pude enviar el pack de stickers.");
    }
  }
};
