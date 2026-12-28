import yts from "yt-search";
import { getVoiceNoteIssues } from "baileys";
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
        throw new Error("El archivo descargado no es un audio válido");
      }

      const issues = await getVoiceNoteIssues(audioBuffer);
      const needsConvert = issues.length > 0;

      await sock.sendMessage(
        chat,
        {
          audio: audioBuffer,
          ptt: true,
          convertAudio: needsConvert
        },
        { quoted: msg, mediaUploadTimeoutMs: 120_000 }
      );
    } catch (e: any) {
      ctx.reply(`◈ Error al descargar audio: ${e?.message || "desconocido"}`).catch(() => {});
    }
  }
};
