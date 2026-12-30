import os from "node:os";
import type { Context } from "#context";
import { registry } from "#loader";
import { db } from "#db";

const CONTEXT_INFO = {
  forwardingScore: 1,
  isForwarded: true,
  forwardedNewsletterMessageInfo: {
    newsletterJid: "120363403176894973@newsletter",
    newsletterName: "✰ Midnight - Official Channel",
    serverMessageId: -1
  }
};

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / (3600 * 24));
  const h = Math.floor((seconds % (3600 * 24)) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);

  return parts.join(" ");
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

let cachedImageBuffer: Buffer | null = null;
let cachedImageUrl = "";
let imageFetchPromise: Promise<Buffer | null> | null = null;

function getBannerBuffer(url: string): Promise<Buffer | null> {
  if (!url) return Promise.resolve(null);
  if (cachedImageBuffer && cachedImageUrl === url) return Promise.resolve(cachedImageBuffer);
  if (imageFetchPromise) return imageFetchPromise;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  imageFetchPromise = fetch(url, { signal: controller.signal })
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((ab) => {
      if (!ab) return null;
      const buf = Buffer.from(ab);
      cachedImageBuffer = buf;
      cachedImageUrl = url;
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      clearTimeout(timeout);
      imageFetchPromise = null;
    });

  return imageFetchPromise;
}

export default {
  command: ["status", "infobot", "botinfo", "estado"],
  example: "status",
  execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, settings } = ctx;

    const startTime = Date.now();
    const s = settings as Record<string, any>;
    const botName = s?.name || "Arlette-Bot";
    const botAvatar = s?.banner || "";
    const devName = s?.dev || "Melody";
    const botVersion = s?.version || "2.0";

    const uptime = formatUptime(process.uptime());
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const ramUsage = `${formatBytes(usedMem)} / ${formatBytes(totalMem)}`;
    const heapUsed = formatBytes(process.memoryUsage().heapUsed);
    const platform = `${os.platform()} (${os.arch()})`;
    const cpuModel = os.cpus()[0]?.model?.trim() || "Desconocido";

    const totalPlugins = registry.size;
    const totalUsers = (db.getStats()?.totalUsers || 0).toLocaleString("en-US");
    const speed = Date.now() - startTime;

    const caption = (
      `⏜᷼͡︵   𐂯᪲ㅤׅㅤׄ✨ິ︬ㅤׄㅤ𐂯᪲ㅤׅㅤ︵᷼͡⏜\n` +
      `     *${botName} — Estado del Sistema*\n` +
      `𓈒     ֯     ִ ⏝͜︶  𓈒       ׄ    ִ   𖩤⚓𖩣 𓈒\n\n` +
      `   ⌗ 🎀 ׂ̼⃨ ⋮ *INFO GENERAL*\n` +
      `> *Owner:* ${devName}\n` +
      `> *Versión:* ${botVersion}\n` +
      `> *Prefijo:* ${usedPrefix}\n` +
      `> *Comandos:* ${totalPlugins}\n` +
      `> *Usuarios:* ${totalUsers}\n\n` +
      `   ⌗ 🩰 ׂ̼⃨ ⋮ *RENDIMIENTO*\n` +
      `> *Velocidad:* ${speed} ms\n` +
      `> *Actividad:* ${uptime}\n` +
      `> *RAM (Bot):* ${heapUsed}\n` +
      `> *RAM (Sistema):* ${ramUsage}\n\n` +
      `   ⌗ 🦢 ׂ̼⃨ ⋮ *SERVIDOR*\n` +
      `> *Plataforma:* ${platform}\n` +
      `> *CPU:* ${cpuModel}\n` +
      `> *Node.js:* ${process.version}`
    ).trimEnd();

    const sendStatus = (imgBuffer: Buffer | null) => {
      if (!imgBuffer) {
        void sock.sendMessage(chat, { text: caption, contextInfo: CONTEXT_INFO }, { quoted: msg }).catch(() => null);
        return;
      }

      const fntak = {
        key: {
          fromMe: false,
          participant: "0@s.whatsapp.net",
          ...(chat ? { remoteJid: chat } : {})
        },
        message: {
          locationMessage: {
            name: `${botName} - Status`,
            jpegThumbnail: imgBuffer
          }
        }
      };

      void sock
        .sendMessage(chat, { image: imgBuffer, caption, contextInfo: CONTEXT_INFO }, { quoted: fntak })
        .catch(() =>
          sock
            .sendMessage(chat, { image: imgBuffer, caption, contextInfo: CONTEXT_INFO }, { quoted: msg })
            .catch(() => sock.sendMessage(chat, { text: caption, contextInfo: CONTEXT_INFO }, { quoted: msg }))
        );
    };

    if (cachedImageBuffer && cachedImageUrl === botAvatar) {
      sendStatus(cachedImageBuffer);
    } else if (botAvatar) {
      void getBannerBuffer(botAvatar).then(sendStatus);
    } else {
      sendStatus(null);
    }
  }
};
