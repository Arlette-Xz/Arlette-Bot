import path from "node:path";
import type { Context } from "#context";
import { registry } from "#loader";
import { db } from "#db";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

function normalizeKey(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function getFolderName(filePath: string): string {
  const parentDir = path
    .basename(path.dirname(filePath))
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
  const clean = normalizeKey(parentDir);
  if (!clean || clean === "commands" || clean === "comandos" || clean === "plugins") {
    return "general";
  }
  return clean;
}

function countVisibleCommands(): number {
  let total = 0;
  for (const [filePath, entry] of registry.entries()) {
    const plugin = entry?.cmd;
    if (!plugin) continue;
    const names = Array.isArray(plugin.command) ? plugin.command : [];
    if (names.length === 0) continue;

    const folderCat = getFolderName(filePath);
    const isOwnerItem = folderCat === "owner" || Boolean(plugin.owner);
    if (isOwnerItem || folderCat === "nsfw") continue;
    total++;
  }
  return total;
}

let cachedImageBuffer: Buffer | null = null;
let cachedImageUrl = "";
let imageFetchPromise: Promise<Buffer | null> | null = null;

async function getBannerBuffer(url: string): Promise<Buffer | null> {
  if (!url) return null;
  if (cachedImageBuffer && cachedImageUrl === url) return cachedImageBuffer;
  if (imageFetchPromise) return imageFetchPromise;

  imageFetchPromise = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      cachedImageBuffer = buf;
      cachedImageUrl = url;
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      imageFetchPromise = null;
    });

  return imageFetchPromise;
}

export default {
  command: ["menu2"],
  description: "Muestra la información del bot con botones.",
  example: "menu2",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, settings } = ctx;

    const s = settings as Record<string, any>;
    const botName = s?.name || "Arlette-Bot";
    const botAvatar = s?.banner || "";
    const devName = s?.dev || "Melody";
    const botVersion = s?.version || "2.0";
    const coinName = s?.coin || "Sweets";
    const userName = (msg?.pushName || "Usuario").trim();
    const greeting = getGreeting();

    const now = new Date();
    const fecha = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
    const stats = db.getStats();
    const totalUsers = (stats?.totalUsers || 0).toLocaleString("en-US");
    const totalVisibleCommands = countVisibleCommands();

    const body = (
      `🌟ᩙ͚   ⠞  ¡🅷𝗈𝗅α , ${greeting} *${userName}*!\n` +
      `Soy *${botName}*, α𝗊uί esƚά mι lιsƚα de comαndos pαɾα ƚι :\n` +
      `𓈒     ֯     ִ ⏝͜︶  𓈒       ׄ    ִ   𖩤⚓𖩣 𓈒\n\n` +
      `⃞̨࣪▒ 🎀̨ᩧ 𝗢𝗐𝗇𝖾𝗿 : *${devName}*\n` +
      `⃞̨࣪▒ 🩰̨ᩧ 𝗣𝗋𝖾𝖿𝗶𝘅 𝗔𝖼𝗍𝗂𝗏𝗈:  ﹙ *${usedPrefix}* ﹚\n` +
      `⃞̨࣪▒ 🦢̨ᩧ 𝗖𝗈𝗺𝗮𝗇𝖽𝗈𝘀:  *${totalVisibleCommands}*\n` +
      `⃞̨࣪▒ 🪞̨ᩧ 𝗨𝘀𝗎𝖺𝗋𝗂𝗈𝘀:  *${totalUsers}*\n` +
      `⃞̨࣪▒ 🍰̨ᩧ 𝗠𝗈𝗇𝖾𝖽𝖺:  *${coinName}*\n` +
      `⃞̨࣪▒ 🌸̨ᩧ 𝗩𝖾𝗋𝗌𝗂𝗈́𝗇:  *${botVersion}*\n` +
      `⃞̨࣪▒ 📅̨ᩧ 𝗙𝖾𝖼𝗁𝖺:  *${fecha}*`
    ).trim();

    setImmediate(() => {
      void (async () => {
        const imgBuffer = botAvatar ? await getBannerBuffer(botAvatar) : null;

        await sock
          .sendMessage(
            chat,
            {
              replyButtons: {
                ...(imgBuffer ? { header: { image: imgBuffer } } : {}),
                body,
                footer: botName,
                buttons: [
                  { id: `${usedPrefix}menu`, text: "📜 Ver Menú" },
                  { id: `${usedPrefix}owner`, text: "👑 Owner" },
                  { id: `${usedPrefix}ping`, text: "🏓 Ping" }
                ]
              }
            },
            { quoted: msg }
          )
          .catch(() =>
            imgBuffer
              ? sock.sendMessage(chat, { image: imgBuffer, caption: body }, { quoted: msg }).catch(() => null)
              : sock.sendMessage(chat, { text: body }, { quoted: msg }).catch(() => null)
          );
      })();
    });
  }
};
