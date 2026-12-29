import { settings } from "#settings";

const SC_URL_RE = /^https?:\/\/(?:m\.|www\.)?soundcloud\.com\/[\w-]+\/[\w-]+/i;

function formatDate(raw: string): string {
  const parts = raw.trim().split("-");
  if (parts.length !== 3) return raw.trim();
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

async function searchSoundCloud(query: string) {
  const res = await fetch(
    `${settings.apis.stellarwa.url}/search/soundcloud?query=${encodeURIComponent(query)}&key=${settings.apis.stellarwa.key}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json?.status || !Array.isArray(json?.results) || json.results.length === 0) {
    return null;
  }
  return json.results[0];
}

async function getAudioBuffer(trackUrl: string): Promise<Buffer> {
  const api = `${settings.apis.stellarwa.url}/dl/soundcloud?url=${encodeURIComponent(trackUrl)}&key=${settings.apis.stellarwa.key}`;
  const res = await fetch(api, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(45_000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = await res.json();
    const dlUrl = json?.data?.dl ?? json?.result?.dl ?? json?.dl ?? json?.url;
    if (!dlUrl || typeof dlUrl !== "string" || !/^https?:\/\//i.test(dlUrl)) {
      throw new Error("Enlace de audio inválido");
    }
    const mediaRes = await fetch(dlUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(45_000)
    });
    if (!mediaRes.ok) throw new Error(`Media HTTP ${mediaRes.status}`);
    const buffer = Buffer.from(await mediaRes.arrayBuffer());
    if (buffer.length < 1024) throw new Error("Audio vacío");
    return buffer;
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 1024) throw new Error("Audio vacío");
  return buffer;
}

export default {
  command: ["soundcloud", "sc", "scdl", "musica2"],
  description: "Busca y descarga audio de SoundCloud.",
  example: "soundcloud tek it",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    const q = String(melody.text ?? melody.args?.join(" ") ?? "").trim();

    if (!q) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎧ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el título o enlace de SoundCloud que deseas buscar.`
      );
    }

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
      const isDirectUrl = SC_URL_RE.test(q);
      const track = isDirectUrl ? null : await searchSoundCloud(q);

      if (!isDirectUrl && !track) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎧ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*.`
        );
      }

      const trackUrl = isDirectUrl ? q : String(track.url).trim();
      const audioPromise = getAudioBuffer(trackUrl);
      audioPromise.catch(() => {});

      if (track) {
        const title = String(track.title ?? "Sin título").trim();
        const author = String(track.author?.name ?? "Desconocido").trim();
        const duration = String(track.duration ?? "--:--").trim();
        const plays = String(track.play_count ?? "0").trim();
        const likes = String(track.like_count ?? "0").trim();
        const date = track.release_date ? formatDate(String(track.release_date)) : "";
        const thumbnail = String(track.thumbnail ?? "").trim();

        const lines = [
          `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*`,
          ``,
          ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝘂𝘁𝗼𝗿: ${author}`,
          ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗗𝘂𝗿𝗮𝗰𝗶𝗼́𝗻: ${duration}`,
          ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗥𝗲𝗽𝗿𝗼𝗱𝘂𝗰𝗰𝗶𝗼𝗻𝗲𝘀: ${plays}`,
          ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗸𝗲𝘀: ${likes}`
        ];

        if (date) {
          lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗙𝗲𝗰𝗵𝗮: ${date}`);
        }

        const caption = lines.join("\n").trimEnd();

        if (thumbnail) {
          sock
            .sendMessage(
              chat,
              { image: { url: thumbnail }, caption, contextInfo },
              { quoted: msg }
            )
            .catch(() => {});
        } else {
          sock
            .sendMessage(chat, { text: caption, contextInfo }, { quoted: msg })
            .catch(() => {});
        }
      }

      const audioBuffer = await audioPromise;

      await sock.sendMessage(
        chat,
        {
          audio: audioBuffer,
          mimetype: "audio/mpeg",
          ptt: false
        },
        { quoted: msg, mediaUploadTimeoutMs: 120_000 }
      );
    } catch (e: any) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎧ິㅤ࣭ㅤׄㅤ Error al descargar audio: ${e?.message ?? "desconocido"}`
      );
    }
  }
};
