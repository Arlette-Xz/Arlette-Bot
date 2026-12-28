import os from "node:os";
import type { Context } from "#context";
import { registry } from "#loader";
import { db } from "#db";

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

async function getBannerBuffer(url: string): Promise<Buffer | null> {
  if (!url) return null;
  if (cachedImageBuffer && cachedImageUrl === url) return cachedImageBuffer;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    cachedImageBuffer = buf;
    cachedImageUrl = url;
    return buf;
  } catch {
    return null;
  }
}

export default {
  command: ["status", "infobot", "botinfo", "estado"],
  description: "Muestra el estado y las estadísticas en tiempo real del bot.",
  example: "status",
  async execute(ctx: Context) {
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
    const stats = db.getStats();
    const totalUsers = (stats?.totalUsers || 0).toLocaleString("en-US");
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

    const contextInfo = {
      forwardingScore: 1,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363403176894973@newsletter",
        newsletterName: "✰ Midnight - Official Channel",
        serverMessageId: -1
      }
    };

    if (botAvatar) {
      const imgBuffer = await getBannerBuffer(botAvatar);
      if (imgBuffer) {
        return sock
          .sendMessage(
            chat,
            {
              product: {
                productImage: imgBuffer,
                productId: "777",
                title: `${botName} - Status`,
                description: caption,
                currencyCode: "USD",
                priceAmount1000: 7770,
                retailerId: devName,
                productImageCount: 1
              },
              body: caption,
              businessOwnerJid: "0@s.whatsapp.net",
              contextInfo
            },
            { quoted: msg }
          )
          .catch(() =>
            sock
              .sendMessage(chat, { image: imgBuffer, caption, contextInfo }, { quoted: msg })
              .catch(() =>
                sock.sendMessage(chat, { text: caption, contextInfo }, { quoted: msg })
              )
          );
      }
    }

    return sock.sendMessage(chat, { text: caption, contextInfo }, { quoted: msg });
  }
};
