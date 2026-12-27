import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { settings } from "#settings";
import type { Context } from "#context";

const SYLPHYY = "https://sylphyy.xyz";
const STEPHANY = settings.apis?.stephany?.url || "https://api.stephany.shop";
const DEFAULT_API_KEY = "KeyCore";
const API_TIMEOUT_MS = 45_000;
const MEDIA_TIMEOUT_MS = 120_000;
const CHUNK_TIMEOUT_MS = 45_000;
const CHUNK_SIZE = 512 * 1024;
const MAX_BYTES = 200 * 1024 * 1024;
const LIMIT_MB = 80;

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const ID_RE =
  /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/|v\/))([a-zA-Z0-9_-]{11})/;

const MEDIA_OPTS = {
  options: {
    timeout: 0,
    maxRedirects: 10,
    maxContentLength: 100 * 1024 * 1024,
    maxBodyLength: 100 * 1024 * 1024,
    headers: { "user-agent": "Mozilla/5.0" }
  },
  mediaUploadTimeoutMs: 1000 * 60 * 60
};

interface VideoResult {
  id: string;
  title: string;
  timestamp: string;
  views: string;
  url: string;
  thumbnail: string;
  author: { name: string };
}

let cachedFfmpegPath: string | null = null;

function getFfmpegPath(): string {
  if (cachedFfmpegPath) return cachedFfmpegPath;
  if (process.env.FFMPEG_PATH) {
    cachedFfmpegPath = process.env.FFMPEG_PATH;
    return cachedFfmpegPath;
  }
  const prefix = process.env.PREFIX || "/data/data/com.termux/files/usr";
  const termuxPath = path.join(prefix, "bin", "ffmpeg");
  cachedFfmpegPath = fs.existsSync(termuxPath) ? termuxPath : "ffmpeg";
  return cachedFfmpegPath;
}

function formatCompactViews(raw?: string): string {
  if (!raw) return "0";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return raw.replace(/visualizaciones|views/gi, "").trim() || "0";

  const num = Number(digits);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

async function fetchBuffer(url: string, headers: Record<string, string>, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref();
  try {
    const res = await fetch(url, { headers, signal: controller.signal, redirect: "follow" });
    const buffer = Buffer.from(await res.arrayBuffer());
    return { res, buffer };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url: string, timeoutMs = API_TIMEOUT_MS): Promise<any> {
  const { res, buffer } = await fetchBuffer(url, { accept: "application/json" }, timeoutMs);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return JSON.parse(buffer.toString("utf8"));
}

function pickUrl(data: any): string | null {
  const candidates = [
    data?.result?.dl_url,
    data?.result?.download,
    data?.result?.downloadUrl,
    data?.dl_url,
    data?.download,
    data?.dl,
    data?.data?.dl
  ];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (typeof c === "string" && /^https?:\/\//i.test(c)) return c;
  }
  return null;
}

function detectMediaKind(buffer: Buffer): "mp3" | "mp4" | "ogg" | null {
  if (!buffer || buffer.length < 12) return null;
  const head = buffer.subarray(0, 16);
  const text = head.toString("latin1").trim().toLowerCase();
  if (text.startsWith("<!doctype") || text.startsWith("<html") || text.startsWith("{")) return null;
  if (buffer.subarray(0, 3).toString("latin1") === "ID3") return "mp3";
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return "mp3";
  if (buffer.subarray(4, 8).toString("latin1") === "ftyp") return "mp4";
  if (buffer.subarray(0, 4).toString("latin1") === "OggS") return "ogg";
  return null;
}

async function downloadByRanges(url: string): Promise<Buffer> {
  const parts: Buffer[] = [];
  let start = 0;
  let total: number | null = null;

  while (true) {
    const end = start + CHUNK_SIZE - 1;
    const { res, buffer } = await fetchBuffer(
      url,
      { "user-agent": "Mozilla/5.0", range: `bytes=${start}-${end}` },
      CHUNK_TIMEOUT_MS
    );

    if (res.status === 200) {
      const length = Number(res.headers.get("content-length") || 0);
      if (length && buffer.length < length) throw new Error("Descarga incompleta");
      return buffer;
    }

    if (res.status !== 206) throw new Error(`HTTP ${res.status}`);

    const match = String(res.headers.get("content-range") || "").match(/\/(\d+)\s*$/);
    if (match) total = Number(match[1]);
    if (total && total > MAX_BYTES) throw new Error("El archivo es demasiado grande");
    if (!buffer.length) throw new Error("Respuesta vacía");

    parts.push(buffer);
    start += buffer.length;

    if (start > MAX_BYTES) throw new Error("El archivo es demasiado grande");
    if (total !== null && start >= total) break;
    if (buffer.length < CHUNK_SIZE && total === null) break;
  }

  const combined = Buffer.concat(parts);
  if (total !== null && combined.length < total) throw new Error("Descarga incompleta");
  return combined;
}

async function downloadFull(url: string): Promise<Buffer> {
  const { res, buffer } = await fetchBuffer(url, { "user-agent": "Mozilla/5.0" }, MEDIA_TIMEOUT_MS);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const length = Number(res.headers.get("content-length") || 0);
  if (length > MAX_BYTES) throw new Error("El archivo es demasiado grande");
  if (length && buffer.length < length) throw new Error("Descarga incompleta");
  return buffer;
}

async function downloadMedia(url: string) {
  let buffer: Buffer;
  try {
    buffer = await downloadByRanges(url);
    if (!detectMediaKind(buffer)) throw new Error("Formato inválido");
  } catch {
    buffer = await downloadFull(url);
  }
  if (buffer.length > MAX_BYTES) throw new Error("El archivo es demasiado grande");
  const kind = detectMediaKind(buffer);
  if (!kind) throw new Error("La descarga no devolvió un archivo multimedia");
  return { buffer, kind };
}

async function firstValidMedia(apiUrls: string[]) {
  const errors: string[] = [];
  for (let i = 0; i < apiUrls.length; i++) {
    try {
      const data = await fetchJson(apiUrls[i]);
      const mediaUrl = pickUrl(data);
      if (!mediaUrl) throw new Error("La API no devolvió un enlace válido");
      return await downloadMedia(mediaUrl);
    } catch (e: any) {
      errors.push(e?.message || String(e));
    }
  }
  throw new Error(errors[errors.length - 1] || "No se pudo descargar el audio");
}

function getApiKey(): string {
  return String((globalThis as any).apikey || process.env.SYLPHYY_API_KEY || DEFAULT_API_KEY).trim();
}

async function getYoutubeAudio(videoUrl: string) {
  const encoded = encodeURIComponent(videoUrl);
  const rawKey = getApiKey();
  const key = encodeURIComponent(rawKey);

  const audioApis: string[] = [];
  if (rawKey) {
    audioApis.push(`${SYLPHYY}/download/ytdl?mode=audio&url=${encoded}&api_key=${key}`);
  }
  audioApis.push(
    `${STEPHANY}/dl/ytmp3?url=${encoded}`,
    `${STEPHANY}/dl/ytaudio?url=${encoded}`
  );

  const media = await firstValidMedia(audioApis);
  if (media.kind === "mp3") return { buffer: media.buffer, mimetype: "audio/mpeg", ext: "mp3" };
  if (media.kind === "ogg") return { buffer: media.buffer, mimetype: "audio/ogg; codecs=opus", ext: "ogg" };
  return { buffer: media.buffer, mimetype: "audio/mp4", ext: "m4a" };
}

async function buscarYouTube(query: string, limite = 5): Promise<VideoResult[]> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=es`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Accept-Language": "es-ES,es;q=0.9",
      Cookie: "CONSENT=YES+1; SOCS=CAI"
    }
  });
  const html = await res.text();

  const m = html.match(/var ytInitialData\s*=\s*(\{.+?\});<\/script>/s);
  if (!m) throw new Error("No se pudo leer la página de YouTube");

  const data = JSON.parse(m[1]);
  const secciones =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

  const resultados: VideoResult[] = [];
  for (let i = 0; i < secciones.length; i++) {
    const items = secciones[i]?.itemSectionRenderer?.contents || [];
    for (let j = 0; j < items.length; j++) {
      const v = items[j].videoRenderer;
      if (!v?.videoId || !v.lengthText) continue;

      resultados.push({
        id: v.videoId,
        title: v.title?.runs?.[0]?.text || "Sin título",
        author: { name: v.ownerText?.runs?.[0]?.text || "Desconocido" },
        timestamp: v.lengthText?.simpleText || "--:--",
        views: formatCompactViews(v.viewCountText?.simpleText),
        url: `https://youtu.be/${v.videoId}`,
        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
      });
      if (resultados.length >= limite) return resultados;
    }
  }
  return resultados;
}

async function buscarVideo(query: string, id?: string): Promise<VideoResult | null> {
  try {
    const results = await buscarYouTube(id || query, 5);
    return (id ? results.find((r) => r.id === id) : results[0]) || null;
  } catch {
    return null;
  }
}

function convertToOpus(buffer: Buffer): Promise<Buffer> {
  const id = randomUUID();
  const input = path.join(os.tmpdir(), `audio-${id}.bin`);
  const output = path.join(os.tmpdir(), `nota-${id}.ogg`);
  fs.writeFileSync(input, buffer);

  return new Promise((resolve, reject) => {
    let error = "";
    let settled = false;
    const ffmpeg = spawn(
      getFfmpegPath(),
      [
        "-y", "-i", input, "-vn",
        "-c:a", "libopus", "-b:a", "64k",
        "-vbr", "on", "-compression_level", "5", "-threads", "0", output
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );

    const finish = (cb: (v: any) => void, value: any) => {
      if (settled) return;
      settled = true;
      try { fs.unlinkSync(input); } catch {}
      try { fs.unlinkSync(output); } catch {}
      cb(value);
    };

    ffmpeg.stderr.on("data", (chunk: Buffer) => { error += chunk.toString(); });
    ffmpeg.on("error", (err: Error) => finish(reject, err));
    ffmpeg.on("close", (code: number | null) => {
      if (code === 0 && fs.existsSync(output)) {
        try {
          finish(resolve, fs.readFileSync(output));
        } catch (err) {
          finish(reject, err);
        }
      } else {
        finish(reject, new Error(`ffmpeg ${code}: ${error.slice(-300)}`));
      }
    });
  });
}

const cleanFileName = (name: string) =>
  String(name)
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100) || "audio";

export default {
  command: ["play", "ytmp3", "yta", "audio", "musica"],
  description: "Busca y descarga audio de YouTube",
  example: "play tek it",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;

    try {
      const query = (ctx.text || ctx.args.join(" ")).trim();
      if (!query) {
        return ctx.reply("ꕤ Ingresa el título o enlace a buscar ✰");
      }

      const urlMatch = query.match(ID_RE);
      const idDirecto = urlMatch?.[1];
      const searchQuery = idDirecto ? `https://youtu.be/${idDirecto}` : query;

      let descarga: Promise<{ buffer: Buffer; mimetype: string; ext: string }> | null = null;
      if (idDirecto) {
        descarga = getYoutubeAudio(`https://www.youtube.com/watch?v=${idDirecto}`);
        descarga.catch(() => {});
      }

      const video = await buscarVideo(searchQuery, idDirecto);
      if (!video && !idDirecto) {
        return ctx.reply("◈ No encontré resultados para tu búsqueda.");
      }

      const videoUrl = video?.url || `https://youtu.be/${idDirecto}`;
      const id = idDirecto || videoUrl.match(ID_RE)?.[1];
      if (!id) {
        return ctx.reply("◈ No pude extraer el ID del video.");
      }

      const title = video?.title || "Sin título";
      const thumbnail = video?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      if (!descarga) {
        descarga = getYoutubeAudio(`https://www.youtube.com/watch?v=${id}`);
        descarga.catch(() => {});
      }

      const caption = `﹒𝜗ৎ      ࣪  *${title}*

ׅ  ׄ  ✿ *Canal* » ${video?.author?.name || "Desconocido"}
ׅ  ׄ  ✿ *Vistas* » ${video?.views || "0"}
ׅ  ׄ  ✿ *Tiempo* » ${video?.timestamp || "--:--"}
ׅ  ׄ  ✿ *Calidad* » 128kbps
ׅ  ׄ  ✿ *Link* » ${videoUrl}`;

      sock
        .sendMessage(chat, { image: { url: thumbnail }, caption }, { quoted: msg })
        .catch(() => {});

      const resDl = await descarga;

      if (!resDl?.buffer || resDl.buffer.length < 1024) {
        throw new Error("El audio descargado está vacío o corrupto");
      }

      const sizeMB = resDl.buffer.length / 1024 / 1024;
      const baseName = cleanFileName(title !== "Sin título" ? title : id);

      if (sizeMB >= LIMIT_MB) {
        await sock.sendMessage(
          chat,
          {
            document: resDl.buffer,
            mimetype: resDl.mimetype,
            fileName: `${baseName}.${resDl.ext}`,
            caption: `﹒𝜗ৎ *${title}* (Documento por peso: ${sizeMB.toFixed(1)} MB)`
          },
          { quoted: msg, ...MEDIA_OPTS }
        );
        return;
      }

      let audio = resDl.buffer;
      let mimetype = resDl.mimetype;
      let fileName = `${baseName}.${resDl.ext}`;
      let convertedToOpus = false;

      if (resDl.ext !== "ogg") {
        try {
          audio = await convertToOpus(resDl.buffer);
          mimetype = "audio/ogg; codecs=opus";
          fileName = `${baseName}.ogg`;
          convertedToOpus = true;
        } catch (convErr: any) {
          console.log("Conversión a opus falló, enviando como audio normal:", convErr?.message);
        }
      }

      if (!audio || audio.length < 512) {
        throw new Error("El audio final está vacío");
      }

      if (convertedToOpus || resDl.ext === "ogg") {
        await sock.sendMessage(
          chat,
          {
            audio,
            mimetype: "audio/ogg; codecs=opus",
            fileName,
            ptt: true
          },
          { quoted: msg, ...MEDIA_OPTS }
        );
      } else {
        await sock.sendMessage(
          chat,
          {
            audio,
            mimetype: resDl.mimetype,
            fileName,
            ptt: false
          },
          { quoted: msg, ...MEDIA_OPTS }
        );
      }
    } catch (e: any) {
      ctx.reply(`◈ Error al descargar audio: ${e?.message || "desconocido"}`).catch(() => {});
    }
  }
};