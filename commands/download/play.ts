import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import yts from "yt-search";
import { settings } from "#settings";

const SYLPHYY = "https://sylphyy.xyz";
const STEPHANY = settings.apis?.stephany?.url || "https://api.stephany.shop";
const MAX_DURATION_SEC = 10 * 60;
const FFMPEG_TIMEOUT_MS = 60_000;
const ID_RE =
  /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/|v\/))([a-zA-Z0-9_-]{11})/;

function formatViews(num?: number): string {
  if (!num || !Number.isFinite(num)) return "0";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function pickUrl(data: any): string | null {
  const list = [
    data?.result?.dl_url,
    data?.result?.download,
    data?.result?.downloadUrl,
    data?.dl_url,
    data?.download,
    data?.dl,
    data?.data?.dl
  ];
  return list.find((u) => typeof u === "string" && /^https?:\/\//i.test(u)) || null;
}

function tempPath(ext: string): string {
  return path.join(tmpdir(), `arlette_play_${randomBytes(6).toString("hex")}.${ext}`);
}

function toOggOpusFile(inputPath: string, outputPath: string): Promise<void> {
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
        "-vn",
        "-c:a",
        "libopus",
        "-b:a",
        "64k",
        "-ar",
        "48000",
        "-ac",
        "1",
        "-avoid_negative_ts",
        "make_zero",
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
      reject(new Error("ffmpeg tardó demasiado al convertir el audio"));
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

async function getAudioUrl(videoUrl: string): Promise<string> {
  const encoded = encodeURIComponent(videoUrl);
  const key = encodeURIComponent(
    String((globalThis as any).apikey || process.env.SYLPHYY_API_KEY || "KeyCore").trim()
  );

  const apis = [
    `${SYLPHYY}/download/ytdl?mode=audio&url=${encoded}&api_key=${key}`,
    `${STEPHANY}/dl/ytmp3?url=${encoded}`,
    `${STEPHANY}/dl/ytaudio?url=${encoded}`
  ];

  for (const api of apis) {
    try {
      const res = await fetch(api, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(45_000)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const dl = pickUrl(data);
      if (dl) return dl;
    } catch {}
  }

  throw new Error("No se pudo obtener el enlace de audio");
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

async function getThumbnailBuffer(url: string): Promise<Buffer | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export default {
  command: ["play", "ytmp3", "yta", "audio", "musica"],
  description: "Busca y descarga audio de YouTube",
  example: "play tek it",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    let inFile = "";
    let outFile = "";

    try {
      const q = (melody.text || melody.args?.join(" ") || "").trim();
      if (!q) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el título o enlace de YouTube que deseas buscar.`
        );
      }

      const idDirecto = q.match(ID_RE)?.[1];
      const video = await buscarYouTube(q, idDirecto);

      if (!video && !idDirecto) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*`
        );
      }

      const durationSec = video?.seconds ?? 0;
      if (durationSec > MAX_DURATION_SEC) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ El audio supera el límite máximo de *10 minutos* (${(video?.timestamp || "--:--").trim()}).`
        );
      }

      const id = (idDirecto || video?.videoId || "").trim();
      if (!id) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*`
        );
      }

      const videoUrl = `https://youtu.be/${id}`;
      const title = (video?.title || "Sin título").trim();
      const author = (video?.author?.name || "Desconocido").trim();
      const viewsNum = video?.views && Number.isFinite(video.views) ? video.views : 0;
      const viewsText = formatViews(viewsNum);
      const durationText = (video?.timestamp || "--:--").trim();
      const thumbnail = video?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      const audioUrlPromise = getAudioUrl(`https://www.youtube.com/watch?v=${id}`);
      audioUrlPromise.catch(() => {});

      const caption = (
        `ㅤㅤㅤ᧔ ׄ ⊹ ︵✿︵ ⊹ ׅ  ᧓\n\n` +
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*\n\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗮𝗻𝗮𝗹: ${author}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗩𝗶𝘀𝘁𝗮𝘀: ${viewsText}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗧𝗶𝗲𝗺𝗽𝗼: ${durationText}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗮𝗹𝗶𝗱𝗮𝗱: 128kbps\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗻𝗸: ${videoUrl}`
      ).trimEnd();

      const thumbBuf = await getThumbnailBuffer(thumbnail);

      if (thumbBuf) {
        sock
          .sendMessage(
            chat,
            {
              product: {
                productImage: thumbBuf,
                productId: id,
                title,
                description: caption,
                currencyCode: "USD",
                priceAmount1000: viewsNum * 1000,
                retailerId: author,
                productImageCount: 1
              },
              body: caption,
              businessOwnerJid: "0@s.whatsapp.net"
            },
            { quoted: msg }
          )
          .catch(() =>
            sock
              .sendMessage(chat, { image: thumbBuf, caption }, { quoted: msg })
              .catch(() => {})
          );
      } else {
        sock
          .sendMessage(chat, { image: { url: thumbnail }, caption }, { quoted: msg })
          .catch(() => {});
      }

      const audioUrl = await audioUrlPromise;
      const audioRes = await fetch(audioUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(45_000)
      });
      if (!audioRes.ok) throw new Error(`HTTP ${audioRes.status}`);

      const rawBuf = Buffer.from(await audioRes.arrayBuffer());
      if (rawBuf.length < 1024) {
        throw new Error("El archivo descargado está vacío o incompleto");
      }

      inFile = tempPath("bin");
      outFile = tempPath("ogg");
      await fs.writeFile(inFile, rawBuf);
      await toOggOpusFile(inFile, outFile);

      const audioBuffer = await fs.readFile(outFile);

      await sock
        .sendMessage(
          chat,
          {
            audio: audioBuffer,
            mimetype: "audio/ogg; codecs=opus",
            ptt: false
          },
          { quoted: msg, mediaUploadTimeoutMs: 120_000 }
        )
        .catch((err: any) => {
          melody.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ Error al enviar audio: ${err?.message || "desconocido"}`).catch(() => {});
        })
        .finally(() => {
          void fs.rm(inFile, { force: true }).catch(() => {});
          void fs.rm(outFile, { force: true }).catch(() => {});
        });
    } catch (e: any) {
      if (inFile) void fs.rm(inFile, { force: true }).catch(() => {});
      if (outFile) void fs.rm(outFile, { force: true }).catch(() => {});
      melody.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ Error al descargar audio: ${e?.message || "desconocido"}`).catch(() => {});
    }
  }
};
