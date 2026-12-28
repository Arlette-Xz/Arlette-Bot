import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import yts from "yt-search";
import { settings } from "#settings";
import type { Context } from "#context";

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
        "-c:a",
        "libopus",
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

export default {
  command: ["play", "ytmp3", "yta", "audio", "musica"],
  description: "Busca y descarga audio de YouTube",
  example: "play tek it",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;
    let inFile = "";
    let outFile = "";

    try {
      const query = (ctx.text || ctx.args.join(" ")).trim();
      if (!query) return ctx.reply("ꕤ Ingresa el título o enlace a buscar ✰");

      const idDirecto = query.match(ID_RE)?.[1];
      const video = await buscarYouTube(query, idDirecto);

      if (!video && !idDirecto) {
        return ctx.reply("◈ No encontré resultados para tu búsqueda.");
      }

      const durationSec = video?.seconds ?? 0;
      if (durationSec > MAX_DURATION_SEC) {
        return ctx.reply(
          `◈ El audio supera el límite máximo de 10 minutos (${video?.timestamp || "--:--"}).`
        );
      }

      const id = idDirecto || video?.videoId;
      if (!id) return ctx.reply("◈ No pude extraer el ID del video.");

      const videoUrl = video?.url || `https://youtu.be/${id}`;
      const title = video?.title || "Sin título";
      const thumbnail = video?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      const audioUrlPromise = getAudioUrl(`https://www.youtube.com/watch?v=${id}`);
      audioUrlPromise.catch(() => {});

      const caption = `﹒𝜗ৎ      ࣪  *${title}*

ׅ  ׄ  ✿ *Canal* » ${video?.author?.name || "Desconocido"}
ׅ  ׄ  ✿ *Vistas* » ${formatViews(video?.views)}
ׅ  ׄ  ✿ *Tiempo* » ${video?.timestamp || "--:--"}
ׅ  ׄ  ✿ *Calidad* » 128kbps
ׅ  ׄ  ✿ *Link* » ${videoUrl}`;

      sock
        .sendMessage(chat, { image: { url: thumbnail }, caption }, { quoted: msg })
        .catch(() => {});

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

      sock
        .sendMessage(
          chat,
          {
            audio: { url: outFile },
            mimetype: "audio/ogg; codecs=opus"
          },
          { quoted: msg, mediaUploadTimeoutMs: 120_000 }
        )
        .catch((err) => {
          ctx.reply(`◈ Error al enviar audio: ${err?.message || "desconocido"}`).catch(() => {});
        })
        .finally(() => {
          void fs.rm(inFile, { force: true }).catch(() => {});
          void fs.rm(outFile, { force: true }).catch(() => {});
        });
    } catch (e: any) {
      if (inFile) void fs.rm(inFile, { force: true }).catch(() => {});
      if (outFile) void fs.rm(outFile, { force: true }).catch(() => {});
      ctx.reply(`◈ Error al descargar audio: ${e?.message || "desconocido"}`).catch(() => {});
    }
  }
};
