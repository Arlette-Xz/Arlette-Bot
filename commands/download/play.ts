import yts from "yt-search";
import { settings } from "#settings";
import type { Context } from "#context";

const SYLPHYY = "https://sylphyy.xyz";
const STEPHANY = settings.apis?.stephany?.url || "https://api.stephany.shop";
const MAX_DURATION_SEC = 10 * 60;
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

function detectAudioFormat(buf: Buffer, contentType = ""): { mimetype: string; ext: string } | null {
  const ct = contentType.toLowerCase();
  if (ct.includes("text/html") || ct.includes("application/json")) return null;

  if (buf.length >= 3 && buf.subarray(0, 3).toString("latin1") === "ID3") {
    return { mimetype: "audio/mpeg", ext: "mp3" };
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    return { mimetype: "audio/mpeg", ext: "mp3" };
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("latin1") === "OggS") {
    return { mimetype: "audio/ogg; codecs=opus", ext: "ogg" };
  }
  if (buf.length >= 8 && buf.subarray(4, 8).toString("latin1") === "ftyp") {
    return { mimetype: "audio/mp4", ext: "m4a" };
  }
  if (ct.includes("audio/mpeg") || ct.includes("audio/mp3")) {
    return { mimetype: "audio/mpeg", ext: "mp3" };
  }
  if (ct.includes("audio/ogg")) {
    return { mimetype: "audio/ogg; codecs=opus", ext: "ogg" };
  }
  if (ct.includes("audio/mp4") || ct.includes("audio/m4a")) {
    return { mimetype: "audio/mp4", ext: "m4a" };
  }
  return null;
}

function cleanName(name: string): string {
  return (
    String(name || "audio")
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "audio"
  );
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

      const audioBuffer = Buffer.from(await audioRes.arrayBuffer());
      if (audioBuffer.length < 1024) {
        throw new Error("El archivo descargado está vacío o incompleto");
      }

      const fmt = detectAudioFormat(audioBuffer, audioRes.headers.get("content-type") || "");
      const fileName = `${cleanName(title !== "Sin título" ? title : id)}.${fmt?.ext || "mp3"}`;

      if (!fmt) {
        await sock.sendMessage(
          chat,
          {
            document: audioBuffer,
            mimetype: "audio/mpeg",
            fileName
          },
          { quoted: msg, mediaUploadTimeoutMs: 120_000 }
        );
        return;
      }

      await sock.sendMessage(
        chat,
        {
          audio: audioBuffer,
          mimetype: fmt.mimetype,
          fileName,
          ptt: false
        },
        { quoted: msg, mediaUploadTimeoutMs: 120_000 }
      );
    } catch (e: any) {
      ctx.reply(`◈ Error al descargar audio: ${e?.message || "desconocido"}`).catch(() => {});
    }
  }
};
