import fs from "node:fs/promises";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import {
  writeExif,
  sendWebpStickerWithSound,
  resolveStickerSound,
  findSoundStickerAudio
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

    console.log("[sticker-audio-debug] ===== INICIO .s =====");
    console.log("[sticker-audio-debug] tipo media:", {
      isImg: Boolean(imgMsg),
      isVid: Boolean(vidMsg),
      isStk: Boolean(stkMsg),
      hasQuotedRaw: Boolean(quotedRaw),
      quotedKeys: quotedRaw ? Object.keys(quotedRaw) : [],
      stkKeys: stkMsg ? Object.keys(stkMsg) : [],
      hasScraperAudioOnMsg: Boolean(findSoundStickerAudio(msg?.message)),
      hasScraperAudioOnQuoted: Boolean(findSoundStickerAudio(quotedRaw)),
      hasScraperAudioOnStk: Boolean(findSoundStickerAudio(stkMsg))
    });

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
    const quotedVideo = quotedRaw?.videoMessage || raw?.videoMessage;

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
      console.log("[sticker-audio-debug] sticker generado:", stickerBuffer.byteLength, "bytes");

      const audioBuf = await resolveStickerSound({
        stickerMsg: stkMsg,
        quotedMessage: quotedRaw,
        audioMsg: quotedAudio,
        videoMsg: quotedVideo,
        includeSavedAudio: false,
        userId: userKey
      });

      console.log("[sticker-audio-debug] resultado audioBuf:", audioBuf ? `${audioBuf.byteLength} bytes` : "NULL");

      if (audioBuf && audioBuf.length > 0) {
        try {
          console.log("[sticker-audio-debug] intentando enviar con sendWebpStickerWithSound...");
          await sendWebpStickerWithSound(sock, chat, stickerBuffer, audioBuf, msg);
          console.log("[sticker-audio-debug] enviado CON AUDIO correctamente");
          return;
        } catch (sendErr: any) {
          console.error("[sticker-audio-debug] ERROR en sendWebpStickerWithSound:", sendErr?.message || sendErr);
          await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
          console.log("[sticker-audio-debug] fallback enviado SIN audio");
          return;
        }
      }

      console.log("[sticker-audio-debug] no se encontró audio, enviando sticker normal");
      await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
    } catch (err) {
      console.error("[sticker-audio-debug] Error en sticker:", err);
      return melody.reply("🎀 No pude procesar ese archivo para convertirlo en sticker.");
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
      console.log("[sticker-audio-debug] ===== FIN .s =====");
    }
  }
};
