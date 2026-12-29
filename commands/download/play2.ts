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
const MAX_SIZE = 40 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 5 * 60_000;
const STELLAR_API = "https://stellarwa.xyz/youtube";
const Y2MATE_API = "https://cnv.cx/v2";
const FRAME_ORIGIN = "https://frame.y2meta-uk.com";
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36";
const processing = new Set<string>();

const stellarHeaders = { "User-Agent": USER_AGENT, Referer: STELLAR_API, Accept: "*/*" };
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
    throw new Error("El video supera los 40 MB");
  }

  let size = 0;
  const limiter = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > MAX_SIZE) return cb(new Error("El video supera los 40 MB"));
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

async function downloadVideo(id: string, file: string): Promise<void> {
  const videoUrl = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  const providers: Array<[string, () => Promise<void>]> = [
    ["Stellar", () => saveVideo(`${STELLAR_API}?format=mp4&url=${videoUrl}`, stellarHeaders, file)],
    ["y2mate 720p", async () => saveVideo(await y2mateUrl(id, 720), y2mateHeaders, file)],
    ["y2mate 360p", async () => saveVideo(await y2mateUrl(id, 360), y2mateHeaders, file)]
  ];
  const errors: string[] = [];

  for (const [name, download] of providers) {
    try {
      await download();
      return;
    } catch (err: any) {
      errors.push(`${name}: ${err?.message || "error"}`);
    }
  }

  throw new Error(errors.join(" | "));
}

async function toWhatsAppMp4(input: string, output: string): Promise<void> {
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

      const key = `${chat}:${melody.senderJid}:${id}`;
      if (processing.has(key)) {
        return melody.reply(`ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ Esta descarga ya está en proceso.`);
      }
      processing.add(key);

      const caption = (
        `ㅤㅤㅤ᧔ ׄ ⊹ ︵✿︵ ⊹ ׅ  ᧓\n\n` +
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*\n\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗮𝗻𝗮𝗹: ${author}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗩𝗶𝘀𝘁𝗮𝘀: ${viewsText}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗧𝗶𝗲𝗺𝗽𝗼: ${durationText}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗙𝗼𝗿𝗺𝗮𝘁𝗼: MP4\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗻𝗸: ${videoUrl}`
      ).trimEnd();

      sock
        .sendMessage(
          chat,
          { image: { url: thumbnail }, caption, contextInfo },
          { quoted: msg }
        )
        .catch(() => {});

      let dir = "";
      try {
        dir = await mkdtemp(join(tmpdir(), "play2-"));
        const input = join(dir, "in.mp4");
        const output = join(dir, "out.mp4");

        await downloadVideo(id, input);
        await toWhatsAppMp4(input, output);

        await sock.sendMessage(
          chat,
          {
            video: { url: output },
            mimetype: "video/mp4",
            fileName: `${title.replace(/[\\/:*?"<>|]/g, "").slice(0, 150) || "video"}.mp4`,
            caption: `ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ *${title}*`
          },
          { quoted: msg, mediaUploadTimeoutMs: 180_000 }
        );
      } finally {
        processing.delete(key);
        if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    } catch (e: any) {
      console.error(`[play2] ${e?.message || e}`);
      melody
        .reply(`ᗜᗜ ׂ₎🎬ິㅤ࣭ㅤׄㅤ No se pudo descargar o enviar el video.`)
        .catch(() => {});
    }
  }
};
