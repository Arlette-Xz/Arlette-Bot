import yts from "yt-search";
import { settings } from "#settings";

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

function isValidMp4(buf: Buffer): boolean {
  if (buf.length < 1024) return false;
  return buf.subarray(4, 8).toString("ascii") === "ftyp";
}

async function fetchVideoFromApi(api: string): Promise<{ buffer: Buffer; quality: string }> {
  const res = await fetch(api, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(45_000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const json = await res.json();
  const dlUrl = json?.data?.dl;
  if (!dlUrl || typeof dlUrl !== "string" || !/^https?:\/\//i.test(dlUrl)) {
    throw new Error("URL inválida");
  }

  const mediaRes = await fetch(dlUrl, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(60_000)
  });
  if (!mediaRes.ok) throw new Error(`Media HTTP ${mediaRes.status}`);

  const contentType = mediaRes.headers.get("content-type") || "";
  if (contentType.includes("text/html") || contentType.includes("application/json")) {
    throw new Error("Respuesta no es video");
  }

  const buffer = Buffer.from(await mediaRes.arrayBuffer());
  if (!isValidMp4(buffer)) {
    throw new Error("Buffer MP4 corrupto o incompleto");
  }

  return {
    buffer,
    quality: String(json?.data?.quality || "auto").trim()
  };
}

async function getVideoBuffer(videoUrl: string): Promise<{ buffer: Buffer; quality: string }> {
  const encoded = encodeURIComponent(videoUrl);

  return Promise.any([
    fetchVideoFromApi(
      `${settings.apis.alyacore.url}/dl/ytdlpmp4?url=${encoded}&quality=auto&key=${settings.apis.alyacore.key}`
    ),
    fetchVideoFromApi(
      `${settings.apis.alyacore.url}/dl/ytmp4?url=${encoded}&quality=auto&key=${settings.apis.alyacore.key}`
    )
  ]);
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

      const { buffer, quality } = await videoPromise;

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
