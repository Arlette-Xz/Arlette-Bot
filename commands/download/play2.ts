import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import yts from "yt-search";
import { settings } from "#settings";

const MAX_DURATION_SEC = 10 * 60;
const FFMPEG_TIMEOUT_MS = 90_000;
const MAX_RETRIES = 3;
const ID_RE =
  /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/|v\/))([a-zA-Z0-9_-]{11})/;

function formatViews(num?: number): string {
  if (!num || !Number.isFinite(num)) return "0";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function isValidMp4(buf: Buffer): boolean {
  if (buf.length < 1024) return false;
  return buf.subarray(4, 8).toString("ascii") === "ftyp";
}

function tempPath(ext: string): string {
  return path.join(tmpdir(), `arlette_play2_${randomBytes(6).toString("hex")}.${ext}`);
}

function fixMp4File(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        inputPath,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        outputPath
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );

    let done = false;
    let stderr = "";
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill("SIGKILL");
      reject(new Error("ffmpeg tardó demasiado al procesar el video"));
    }, FFMPEG_TIMEOUT_MS);
    timer.unref?.();

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString();
    });

    child.on("error", (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `ffmpeg falló (código ${code})`));
    });
  });
}

async function getVideoBuffer(videoUrl: string): Promise<{ buffer: Buffer; quality: string }> {
  const encoded = encodeURIComponent(videoUrl);
  const api = `${settings.apis.alyacore.url}/dl/ytmp4?url=${encoded}&quality=auto&key=${settings.apis.alyacore.key}`;
  let lastError = "No se pudo obtener el video";

  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      const res = await fetch(api, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(45_000)
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }

      const json = await res.json();
      const dlUrl = json?.data?.dl;
      if (!dlUrl || typeof dlUrl !== "string" || !/^https?:\/\//i.test(dlUrl)) {
        lastError = "URL de descarga inválida";
        continue;
      }

      const mediaRes = await fetch(dlUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(60_000)
      });
      if (!mediaRes.ok) {
        lastError = `Media HTTP ${mediaRes.status}`;
        continue;
      }

      const contentType = mediaRes.headers.get("content-type") || "";
      if (contentType.includes("text/html") || contentType.includes("application/json")) {
        lastError = "La respuesta no es un video";
        continue;
      }

      const buffer = Buffer.from(await mediaRes.arrayBuffer());
      if (!isValidMp4(buffer)) {
        lastError = "Buffer MP4 inválido o incompleto";
        continue;
      }

      return {
        buffer,
        quality: String(json?.data?.quality || "auto").trim()
      };
    } catch (err: any) {
      lastError = err?.message || "Error de conexión";
    }
  }

  throw new Error(lastError);
}

async function buscarYouTube(query: string, id?: string) {
  try {
    if (id) {
      return await yts({ videoId: id });
    }
    const res = await yts(query);
    return res.videos?.[0] || null;
  } catch {
    return null;
  }
}

export default {
  command: ["play2", "ytmp4", "ytv", "video"],
  description: "Busca y descarga video de YouTube",
  example: "play2 tek it",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    let inFile = "";
    let outFile = "";

    const contextInfo = {
      forwardingScore: 1,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363403176894973@newsletter",
        newsletterName: "✰ Midnight - Official Channel",
        serverMessageId: -1
      }
    };

    try {
      const q = (melody.text || melody.args?.join(" ") || "").trim();
      if (!q) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el título o enlace de YouTube que deseas buscar.`
        );
      }

      const idDirecto = q.match(ID_RE)?.[1];
      const video = await buscarYouTube(q, idDirecto);

      if (!video && !idDirecto) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*`
        );
      }

      const durationSec = video?.seconds ?? 0;
      if (durationSec > MAX_DURATION_SEC) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ El video supera el límite máximo de *10 minutos* (${(video?.timestamp || "--:--").trim()}).`
        );
      }

      const id = (idDirecto || video?.videoId || "").trim();
      if (!id) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*`
        );
      }

      const videoUrl = `https://youtu.be/${id}`;
      const title = (video?.title || "Sin título").trim();
      const author = (video?.author?.name || "Desconocido").trim();
      const viewsNum = video?.views && Number.isFinite(video.views) ? video.views : 0;
      const viewsText = formatViews(viewsNum);
      const durationText = (video?.timestamp || "--:--").trim();
      const thumbnail = video?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      const videoPromise = getVideoBuffer(videoUrl);
      videoPromise.catch(() => {});

      const caption = (
        `ㅤㅤㅤ᧔ ׄ ⊹ ︵✿︵ ⊹ ׅ  ᧓\n\n` +
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*\n\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗮𝗻𝗮𝗹: ${author}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗩𝗶𝘀𝘁𝗮𝘀: ${viewsText}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗧𝗶𝗲𝗺𝗽𝗼: ${durationText}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗮𝗹𝗶𝗱𝗮𝗱: auto\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗻𝗸: ${videoUrl}`
      ).trimEnd();

      sock
        .sendMessage(
          chat,
          { image: { url: thumbnail }, caption, contextInfo },
          { quoted: msg }
        )
        .catch(() => {});

      const { buffer, quality } = await videoPromise;

      inFile = tempPath("raw");
      outFile = tempPath("mp4");
      await fs.writeFile(inFile, buffer);
      await fixMp4File(inFile, outFile);
      const finalBuffer = await fs.readFile(outFile);

      await sock.sendMessage(
        chat,
        {
          video: finalBuffer,
          mimetype: "video/mp4",
          caption: `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ *${title}* (${quality})`
        },
        { quoted: msg, mediaUploadTimeoutMs: 120_000 }
      );
    } catch (e: any) {
      melody
        .reply(`ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ Error al descargar video: ${e?.message || "desconocido"}`)
        .catch(() => {});
    } finally {
      if (inFile) void fs.rm(inFile, { force: true }).catch(() => {});
      if (outFile) void fs.rm(outFile, { force: true }).catch(() => {});
    }
  }
};
