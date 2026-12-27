import { settings } from "#settings";
import type { Context } from "#context";

const API_TIMEOUT_MS = 30_000;
const URL_RE = /https?:\/\/[^\s]+/i;

function formatCompact(num?: number | string): string {
  const n = Number(num || 0);
  if (Number.isNaN(n) || n <= 0) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function formatDuration(seconds?: number): string {
  const sec = Number(seconds || 0);
  if (!sec || Number.isNaN(sec)) return "--:--";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default {
  command: ["tt", "ttdl", "tiktok"],
  description: "Descarga videos de TikTok sin marca de agua",
  example: "tt https://vt.tiktok.com/ZStNVq8CJ/",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;
    const raw = (ctx.text || ctx.args.join(" ")).trim();
    const urlMatch = raw.match(URL_RE);

    if (!urlMatch) {
      return ctx.reply("ꕤ Ingresa el enlace de TikTok a descargar ✰");
    }

    const link = urlMatch[0];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    timer.unref();

    try {
      const res = await fetch(
        `${settings.apis.stephany.url}/dl/tiktok?url=${encodeURIComponent(link)}&hd=1`,
        {
          headers: { accept: "application/json" },
          signal: controller.signal
        }
      );

      if (!res.ok) throw new Error(`API respondió HTTP ${res.status}`);

      const json: any = await res.json();
      const data = json?.result;

      if (!json?.status || !data) {
        return ctx.reply("◈ No pude obtener los datos del video de TikTok.");
      }

      const videoUrl = data.video_sin_marca || data.video_con_marca;
      if (!videoUrl) {
        return ctx.reply("◈ No se encontró una URL de video válida.");
      }

      const autor = data.autor?.id || data.autor?.nombre || "Desconocido";
      const titulo = (data.titulo || `TikTok de @${autor}`).trim().slice(0, 140);
      const stats = data.estadisticas || {};

      const caption = `﹒𝜗ৎ      ࣪  *${titulo}*

ׅ  ׄ  ✿ *Autor* » @${autor}
ׅ  ׄ  ✿ *Vistas* » ${formatCompact(stats.vistas)}
ׅ  ׄ  ✿ *Likes* » ${formatCompact(stats.likes)}
ׅ  ׄ  ✿ *Tiempo* » ${formatDuration(data.duracion)}
ׅ  ׄ  ✿ *Link* » ${link}`.trim();

      await sock.sendMessage(
        chat,
        {
          video: { url: videoUrl },
          mimetype: "video/mp4",
          fileName: `${data.id || "tiktok"}.mp4`,
          caption
        },
        { quoted: msg }
      );
    } catch (err: any) {
      const msgErr = err?.name === "AbortError" ? "Tiempo de espera agotado" : err?.message || "desconocido";
      ctx.reply(`◈ Error al descargar TikTok: ${msgErr}`).catch(() => {});
    } finally {
      clearTimeout(timer);
    }
  }
};
