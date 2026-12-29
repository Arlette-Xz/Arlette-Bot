import axios from "axios";
import yts from "yt-search";
import { settings } from "#settings";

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

async function getVideoBuffer(videoUrl: string): Promise<{ buffer: Buffer; quality: string }> {
  const encoded = encodeURIComponent(videoUrl);
  const api = `${settings.apis.alyacore.url}/dl/ytmp4?url=${encoded}&quality=auto&key=${settings.apis.alyacore.key}`;
  let lastError = "No se pudo obtener el video";

  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      const { data: json } = await axios.get(api, {
        headers: { accept: "application/json" },
        timeout: 45_000
      });

      const dlUrl = json?.data?.dl;
      if (!dlUrl || typeof dlUrl !== "string" || !/^https?:\/\//i.test(dlUrl)) {
        lastError = "URL de descarga inválida";
        continue;
      }

      const mediaRes = await axios.get(dlUrl, {
        responseType: "arraybuffer",
        headers: { "User-Agent": "Mozilla/5.0" },
        timeout: 60_000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });

      const contentType = String(mediaRes.headers?.["content-type"] || "");
      if (contentType.includes("text/html") || contentType.includes("application/json")) {
        lastError = "La respuesta no es un video";
        continue;
      }

      const buffer = Buffer.from(mediaRes.data);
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
