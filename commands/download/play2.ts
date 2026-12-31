import { execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import yts from "yt-search";

const run = promisify(execFile);
const MAX_DURATION_SEC = 10 * 60;
const MAX_SIZE = 180 * 1024 * 1024;
const MAX_RETRIES = 3;
const DOWNLOAD_TIMEOUT = 5 * 60_000;
const Y2MATE_API = "https://cnv.cx/v2";
const FRAME_ORIGIN = "https://frame.y2meta-uk.com";
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36";
const y2mateHeaders = {
  "User-Agent": USER_AGENT,
  Origin: FRAME_ORIGIN,
  Referer: `${FRAME_ORIGIN}/`,
  Accept: "*/*"
};
const ID_RE =
  /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/|v\/))([a-zA-Z0-9_-]{11})/;

function formatViews(num?: number): string {
  if (!num || !Number.isFinite(num)) return "0";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

async function saveVideo(url: string, headers: Record<string, string>, file: string): Promise<void> {
  const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT);
  const res = await fetch(url, { headers, signal });
  const type = (res.headers.get("content-type") || "").toLowerCase();

  if (!res.ok || !res.body || type.includes("json") || type.includes("html") || type.startsWith("audio/")) {
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status}, respuesta sin video`);
  }

  const length = Number(res.headers.get("content-length") || 0);
  const expected = Number(res.headers.get("x-expected-bytes") || 0);
  if (length > MAX_SIZE || expected > MAX_SIZE) {
    await res.body.cancel();
    throw new Error("El video supera los 180 MB");
  }

  let size = 0;
  const limiter = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > MAX_SIZE) return cb(new Error("El video supera los 180 MB"));
      cb(null, chunk);
    }
  });

  await pipeline(Readable.fromWeb(res.body as any), limiter, createWriteStream(file), { signal });

  if (length && !res.headers.get("content-encoding") && size !== length) {
    throw new Error("Descarga incompleta");
  }

  const head = Buffer.alloc(12);
  const handle = await open(file, "r");
  try {
    await handle.read(head, 0, head.length, 0);
  } finally {
    await handle.close();
  }

  if (size < 1024 || head.toString("ascii", 4, 8) !== "ftyp") {
    throw new Error("El archivo no es un MP4 válido");
  }
}

async function y2mateUrl(id: string, quality: number): Promise<string> {
  const keyRes = await fetch(`${Y2MATE_API}/sanity/key?id=${id}`, {
    headers: { ...y2mateHeaders, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000)
  });
  if (!keyRes.ok) throw new Error(`key HTTP ${keyRes.status}`);
  const { key } = (await keyRes.json()) as { key?: string };
  if (!key) throw new Error("sin key");

  const res = await fetch(`${Y2MATE_API}/converter`, {
    method: "POST",
    headers: { ...y2mateHeaders, "Content-Type": "application/x-www-form-urlencoded", key },
    body: new URLSearchParams({
      link: `https://youtu.be/${id}`,
      format: "mp4",
      audioBitrate: "128",
      videoQuality: String(quality),
      filenameStyle: "pretty",
      vCodec: "h264"
    }),
    signal: AbortSignal.timeout(60_000)
  });
  if (!res.ok) throw new Error(`converter HTTP ${res.status}`);
  const data = (await res.json()) as { url?: string };
  if (!data.url?.startsWith("https://")) throw new Error("sin enlace");
  return data.url;
}

async function prepareVideo(input: string, output: string): Promise<void> {
  const { stdout } = await run("ffprobe", [
    "-v", "error",
    "-show_entries", "stream=codec_name,pix_fmt",
    "-of", "csv=p=0",
    input
  ]);
  const videoOk = /^h264,yuv420p/m.test(stdout);
  const audioOk = /^aac/m.test(stdout);

  await run(
    "ffmpeg",
    [
      "-v", "error",
      "-y",
      "-i", input,
      "-map", "0:v:0",
      "-map", "0:a:0?",
      ...(videoOk
        ? ["-c:v", "copy"]
        : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p"]),
      "-c:a", audioOk ? "copy" : "aac",
      "-movflags", "+faststart",
      output
    ],
    { timeout: 10 * 60_000 }
  );
}

async function getVideoFile(id: string, dir: string): Promise<{ file: string; quality: string }> {
  const input = join(dir, "in.mp4");
  const output = join(dir, "out.mp4");
  let lastError = "No se pudo obtener el video";

  for (let i = 0; i < MAX_RETRIES; i++) {
    const quality = i < 2 ? 720 : 360;
    try {
      await saveVideo(await y2mateUrl(id, quality), y2mateHeaders, input);
      await prepareVideo(input, output);
      return { file: output, quality: `${quality}p` };
    } catch (err: any) {
      lastError = err?.message || "Error de conexión";
      if (lastError.includes("180 MB") && quality === 360) break;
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

    let dir = "";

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

      dir = await mkdtemp(join(tmpdir(), "play2-"));
      const videoPromise = getVideoFile(id, dir);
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

      const { file, quality } = await videoPromise;

      await sock.sendMessage(
        chat,
        {
          video: { url: file },
          mimetype: "video/mp4",
          caption: `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ *${title}* (${quality})`
        },
        { quoted: msg, mediaUploadTimeoutMs: 10 * 60_000 }
      );
    } catch (e: any) {
      console.error(`[play2] ${e?.message || e}`);
      melody
        .reply(`ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ Error al descargar video: ${e?.message || "desconocido"}`)
        .catch(() => {});
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
};
