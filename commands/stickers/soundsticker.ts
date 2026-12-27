import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import {
  writeExif,
  sendWebpStickerWithSound,
  getUserAudio,
  extractStickerSound,
  extractVideoAudio
} from "#stickers";
import { db } from "#db";

const SEPARATORS = ["/", "|", "•"];

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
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

function trimVideoForStickerSound(videoBuf: Buffer, seconds = 20): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const tmpIn = path.join(tmpdir(), `${randomBytes(6).toString("hex")}.mp4`);
    const tmpOut = path.join(tmpdir(), `${randomBytes(6).toString("hex")}.mp4`);

    fs.writeFile(tmpIn, videoBuf)
      .then(() => {
        const child = spawn(
          "ffmpeg",
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            tmpIn,
            "-t",
            String(seconds),
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-crf",
            "28",
            "-an",
            tmpOut
          ],
          { stdio: ["ignore", "ignore", "pipe"] }
        );

        let stderr = "";
        child.stderr.on("data", (d) => {
          stderr += d.toString();
        });
        child.on("error", reject);
        child.on("close", async (code) => {
          await fs.rm(tmpIn, { force: true }).catch(() => {});
          if (code !== 0) {
            await fs.rm(tmpOut, { force: true }).catch(() => {});
            reject(new Error(stderr.trim() || `ffmpeg falló con código ${code}`));
            return;
          }
          try {
            const out = await fs.readFile(tmpOut);
            await fs.rm(tmpOut, { force: true }).catch(() => {});
            resolve(out);
          } catch (err) {
            reject(err);
          }
        });
      })
      .catch(reject);
  });
}

export default {
  command: ["stickeraudio", "saudio"],
  description: "Convierte un video, imagen o sticker en un sticker con audio.",
  example: "stickeraudio Mi Pack | Mi Autor",
  async execute(melody: any) {
    const { client: sock, chat, msg, settings, text, prefix: usedPrefix } = melody;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const mediaSource = quotedRaw || raw;
    const imgMsg = mediaSource?.imageMessage;
    const vidMsg = mediaSource?.videoMessage;
    const stkMsg = mediaSource?.stickerMessage;

    if (!imgMsg && !vidMsg && !stkMsg) {
      return melody.reply(
        `🎀 Responde a un *video*, *imagen* o *sticker* con *${usedPrefix}stickeraudio*.\n` +
        `> Si respondes a un video, toma su propio audio (o usa un audio citado / guardado con *${usedPrefix}saveaudio*).`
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
    const rawArg = typeof text === "string" ? text.trim() : "";

    let packname: string;
    let author: string;

    if (rawArg.length > 0) {
      const parsed = parseMetaInput(rawArg);
      packname = parsed.packname;
      author = parsed.author;
    } else if (dbUser?.stickerPack || dbUser?.stickerAuthor) {
      packname = dbUser.stickerPack;
      author = dbUser.stickerAuthor;
    } else {
      packname = settings?.name || "Arlette-Bot";
      author = dbUser?.pushName || melody.user?.pushName || msg?.pushName || "Usuario";
    }

    const quotedAudio = quotedRaw?.audioMessage || raw?.audioMessage;
    const quotedVideo = quotedRaw?.videoMessage || raw?.videoMessage;

    let tmpOut = "";
    try {
      let mediaBuf: Buffer;
      let mimetype: string;

      if (vidMsg) {
        const stream = await downloadContentFromMessage(vidMsg, "video");
        const rawVidBuf = await streamToBuffer(stream);
        mediaBuf = await trimVideoForStickerSound(rawVidBuf, 20);
        mimetype = "video/mp4";
      } else if (imgMsg) {
        const stream = await downloadContentFromMessage(imgMsg, "image");
        mediaBuf = await streamToBuffer(stream);
        mimetype = imgMsg.mimetype || "image/jpeg";
      } else {
        const stream = await downloadContentFromMessage(stkMsg, "sticker");
        mediaBuf = await streamToBuffer(stream);
        mimetype = "image/webp";
      }

      let audioBuf: Buffer | null = null;
      if (quotedAudio) {
        const audStream = await downloadContentFromMessage(quotedAudio, "audio");
        audioBuf = await streamToBuffer(audStream);
      } else if (quotedVideo) {
        audioBuf = await extractVideoAudio(quotedVideo);
      } else if (stkMsg) {
        audioBuf = await extractStickerSound(stkMsg);
      }

      if (!audioBuf || !audioBuf.length) {
        audioBuf = getUserAudio(userKey);
      }

      if (!audioBuf || !audioBuf.length) {
        return melody.reply(
          `🎀 No encontré audio en el video ni audio guardado.\n` +
          `> Responde a un audio o video, o guárdalo con *${usedPrefix}saveaudio*.`
        );
      }

      tmpOut = await writeExif({ mimetype, data: mediaBuf }, { packname, author });
      const stickerBuf = await fs.readFile(tmpOut);
      await sendWebpStickerWithSound(sock, chat, stickerBuf, audioBuf, msg);
    } catch (err: any) {
      console.error("Error en stickeraudio:", err);
      return melody.reply(
        err?.message?.includes("1 MB")
          ? "🎀 El audio supera el límite de 1 MB para stickers con sonido."
          : "🎀 No pude crear o enviar el video sticker con sonido."
      );
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
