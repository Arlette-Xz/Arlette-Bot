import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import {
  writeExif,
  sendWebpStickerWithSound,
  extractStickerSound,
  extractVideoAudio,
  getUserAudio
} from "#stickers";
import { db } from "#db";

const SEPARATORS = ["/", "|", "•"];
const stickerMetaStore: Map<string, { pack: string; author: string }> =
  ((globalThis as any).__arletteStickerMeta ??= new Map());

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function parseMetaInput(rawArg: string): { packname: string; author: string } {
  let sepIdx = -1;
  for (let i = 0; i < SEPARATORS.length; i++) {
    const idx = rawArg.indexOf(SEPARATORS[i]);
    if (idx !== -1 && (sepIdx === -1 || idx < sepIdx)) {
      sepIdx = idx;
    }
  }

  if (sepIdx !== -1) {
    return {
      packname: rawArg.slice(0, sepIdx).trim(),
      author: rawArg.slice(sepIdx + 1).trim()
    };
  }

  return {
    packname: rawArg,
    author: ""
  };
}

export default {
  command: ["s", "sticker", "stiker"],
  description: "Crea un sticker desde foto/video o roba otro sticker conservando su audio si tiene.",
  example: "s Hola / Arlette",
  async execute(melody: any) {
    const { client: sock, chat, msg, settings, prefix: usedPrefix, text } = melody;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const mediaSource = quotedRaw || raw;
    const imgMsg = mediaSource?.imageMessage;
    const vidMsg = mediaSource?.videoMessage;
    const stkMsg = mediaSource?.stickerMessage;

    if (!imgMsg && !vidMsg && !stkMsg) {
      return melody.reply(
        `🎀 Responde a una *foto*, *video* o *sticker* para convertirlo o robarlo.\n` +
        `> Tip: usa *${usedPrefix}setmeta pack / autor* para personalizarlo.`
      );
    }

    const senderCandidate =
      melody.senderJid || melody.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const storeMeta = stickerMetaStore.get(userKey) || null;

    const hasSavedMeta = Boolean(dbUser?.stickerPack || dbUser?.stickerAuthor || storeMeta);
    const savedPack = dbUser?.stickerPack || storeMeta?.pack || "";
    const savedAuthor = dbUser?.stickerAuthor || storeMeta?.author || "";

    const defaultPack = settings?.name || "Arlette-Bot";
    const defaultAuthor = dbUser?.pushName || melody.user?.pushName || msg?.pushName || "Usuario";

    const rawArg = typeof text === "string" ? text.trim() : "";

    let packname: string;
    let author: string;

    if (rawArg.length > 0) {
      const parsed = parseMetaInput(rawArg);
      packname = parsed.packname;
      author = parsed.author;
    } else if (hasSavedMeta) {
      packname = savedPack;
      author = savedAuthor;
    } else {
      packname = defaultPack;
      author = defaultAuthor;
    }

    const quotedAudio = quotedRaw?.audioMessage || raw?.audioMessage;

    let tmpOut = "";
    try {
      let buffer: Buffer;
      let mimetype: string;

      if (imgMsg) {
        const stream = await downloadContentFromMessage(imgMsg, "image");
        buffer = await streamToBuffer(stream);
        mimetype = imgMsg.mimetype || "image/jpeg";
      } else if (vidMsg) {
        const stream = await downloadContentFromMessage(vidMsg, "video");
        buffer = await streamToBuffer(stream);
        mimetype = vidMsg.mimetype || "video/mp4";
      } else {
        const stream = await downloadContentFromMessage(stkMsg, "sticker");
        buffer = await streamToBuffer(stream);
        mimetype = "image/webp";
      }

      tmpOut = await writeExif(
        { mimetype, data: buffer },
        { packname, author }
      );

      const stickerBuffer = await fs.readFile(tmpOut);

      let audioBuf: Buffer | null = null;
      if (quotedAudio) {
        const audStream = await downloadContentFromMessage(quotedAudio, "audio");
        audioBuf = await streamToBuffer(audStream);
      } else if (stkMsg) {
        audioBuf = await extractStickerSound(stkMsg);
      } else if (vidMsg && rawArg.toLowerCase().includes("audio")) {
        audioBuf = (await extractVideoAudio(vidMsg)) || getUserAudio(userKey);
      }

      if (audioBuf && audioBuf.length > 0) {
        try {
          await sendWebpStickerWithSound(sock, chat, stickerBuffer, audioBuf, msg);
          return;
        } catch {
          await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
          return;
        }
      }

      await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
    } catch (err) {
      console.error("Error en sticker:", err);
      return melody.reply("🎀 No pude procesar ese archivo para convertirlo en sticker.");
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
