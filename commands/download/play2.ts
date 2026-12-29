import http from "node:http";
import https from "node:https";
import { Writable } from "node:stream";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import yts from "yt-search";
import { settings } from "#settings";

const run = promisify(execFile);
const MAX_DURATION_SEC = 10 * 60;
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

function streamGet(url: string, timeoutMs: number, redirects = 5): Promise<{ buffer: Buffer; contentType: string }> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          "User-Agent": "Mozilla/5.0",
          Accept: "*/*"
        },
        timeout: timeoutMs
      },
      (res) => {
        const status = res.statusCode || 0;
        const location = res.headers.location;

        if (status >= 300 && status < 400 && location && redirects > 0) {
          res.resume();
          const nextUrl = new URL(location, url).toString();
          resolve(streamGet(nextUrl, timeoutMs, redirects - 1));
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`HTTP ${status}`));
          return;
        }

        const chunks: Buffer[] = [];
        const collector = new Writable({
          write(chunk, _enc, cb) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            cb();
          }
        });

        res.pipe(collector);

        collector.on("finish", () => {
          resolve({
            buffer: Buffer.concat(chunks),
            contentType: String(res.headers["content-type"] || "")
          });
        });

        collector.on("error", reject);
        res.on("error", reject);
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Tiempo de espera agotado"));
    });

    req.on("error", reject);
  });
}

async function toWhatsAppMp4(buffer: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "play2-"));
  const input = join(dir, "in.mp4");
  const output = join(dir, "out.mp4");

  try {
    await writeFile(input, buffer);

    const { stdout } = await run("ffprobe", [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=codec_name,pix_fmt",
      "-of", "csv=p=0",
      input
    ]);
    const [codec, pixFmt] = stdout.trim().split(",");

    const videoArgs =
      codec === "h264" && pixFmt === "yuv420p"
        ? ["-c:v", "copy"]
        : [
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "26",
            "-pix_fmt", "yuv420p",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2"
          ];

    await run(
      "ffmpeg",
      [
        "-v", "error",
        "-y",
        "-i", input,
        "-map", "0:v:0",
        "-map", "0:a:0?",
        ...videoArgs,
        "-c:a", "aac",
        "-b:a", "128k",
        "-movflags", "+faststart",
        output
      ],
      { timeout: 10 * 60_000 }
    );

    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function getVideoBuffer(videoUrl: string): Promise<{ buffer: Buffer; quality: string }> {
  const encoded = encodeURIComponent(videoUrl);
  const api = `${settings.apis.alyacore.url}/dl/ytmp4?url=${encoded}&quality=auto&key=${settings.apis.alyacore.key}`;
  let lastError = "No se pudo obtener el video";

  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      const apiRes = await streamGet(api, 45_000);
      const json = JSON.parse(apiRes.buffer.toString("utf8"));

      const dlUrl = json?.data?.dl;
      if (!dlUrl || typeof dlUrl !== "string" || !/^https?:\/\//i.test(dlUrl)) {
        lastError = "URL de descarga inválida";
        continue;
      }

      const mediaRes = await streamGet(dlUrl, 60_000);
      if (mediaRes.contentType.includes("text/html") || mediaRes.contentType.includes("application/json")) {
        lastError = "La respuesta no es un video";
        continue;
      }

      if (!isValidMp4(mediaRes.buffer)) {
        lastError = "Buffer MP4 inválido o incompleto";
        continue;
      }

      return {
        buffer: mediaRes.buffer,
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

      const { buffer: rawBuffer, quality } = await videoPromise;
      const buffer = await toWhatsAppMp4(rawBuffer);

      await sock.sendMessage(
        chat,
        {
          video: buffer,
          mimetype: "video/mp4",
          caption: `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ *${title}* (${quality})`
        },
        { quoted: msg, mediaUploadTimeoutMs: 120_000 }
      );
    } catch (e: any) {
      melody
        .reply(`ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ Error al descargar video: ${e?.message || "desconocido"}`)
        .catch(() => {});
    }
  }
};
