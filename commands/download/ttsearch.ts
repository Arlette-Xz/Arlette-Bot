import { settings } from "#settings";

function formatNumber(num?: number): string {
  if (!num || !Number.isFinite(num)) return "0";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return "--:--";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default {
  command: ["ttsearch", "tiktoksearch"],
  description: "Busca y envía un video de TikTok por palabra.",
  example: "ttsearch Bruce Wayne",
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
      const q = String(melody.text ?? melody.args?.join(" ") ?? "").trim();
      if (!q) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎥ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` la palabra o frase que deseas buscar en TikTok.`
        );
      }

      const res = await fetch(
        `${settings.apis.stephany.url}/dl/tiktokplay?q=${encodeURIComponent(q)}`,
        {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(25_000)
        }
      );

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();
      const data = json?.result;

      if (!json?.status || !data) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎥ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*.`
        );
      }

      const videoUrl = String(data.video_sin_marca ?? data.video_con_marca ?? "").trim();
      if (!videoUrl) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎥ິㅤ࣭ㅤׄㅤ No se encontró una URL de video válida.`
        );
      }

      const videoRes = await fetch(videoUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(60_000)
      });

      if (!videoRes.ok) throw new Error(`Media HTTP ${videoRes.status}`);

      const videoBuffer = Buffer.from(await videoRes.arrayBuffer());
      if (videoBuffer.length < 1024) {
        throw new Error("El video descargado está vacío o incompleto");
      }

      const title = String(data.titulo ?? "Sin título").trim();
      const author = String(data.autor?.nombre ?? data.autor?.id ?? "Desconocido").trim();
      const duration = formatDuration(Number(data.duracion));
      const views = formatNumber(Number(data.estadisticas?.vistas));
      const likes = formatNumber(Number(data.estadisticas?.likes));
      const comments = formatNumber(Number(data.estadisticas?.comentarios));
      const shares = formatNumber(Number(data.estadisticas?.compartidos));

      const caption = (
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*\n\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝘂𝘁𝗼𝗿: ${author}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗗𝘂𝗿𝗮𝗰𝗶𝗼́𝗻: ${duration}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗩𝗶𝘀𝘁𝗮𝘀: ${views}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗸𝗲𝘀: ${likes}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗼𝗺𝗲𝗻𝘁𝗮𝗿𝗶𝗼𝘀: ${comments}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗼𝗺𝗽𝗮𝗿𝘁𝗶𝗱𝗼𝘀: ${shares}`
      ).trimEnd();

      await sock.sendMessage(
        chat,
        {
          video: videoBuffer,
          mimetype: "video/mp4",
          caption,
          contextInfo
        },
        { quoted: msg, mediaUploadTimeoutMs: 120_000 }
      );
    } catch (e: any) {
      melody
        .reply(`ᗜᗜ ׂ₎🎥ິㅤ࣭ㅤׄㅤ Error al buscar en TikTok: ${e?.message || "desconocido"}`)
        .catch(() => {});
    }
  }
};
