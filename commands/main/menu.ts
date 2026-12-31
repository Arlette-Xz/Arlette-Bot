import path from "node:path";
import type { Context } from "#context";
import { registry } from "#loader";
import { db } from "#db";

const readMore = String.fromCharCode(8206).repeat(4001);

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

const FOLDER_ICONS: Record<string, string> = {
  main: "🎀",
  general: "🎀",
  admin: "🗝️",
  ff: "🧸",
  economy: "🍰",
  gacha: "🎴",
  fun: "🍓",
  group: "🦢",
  store: "🛍️",
  profile: "🪞",
  stickers: "🫧",
  play: "🎧",
  download: "💌",
  logo: "🌷",
  tools: "🩰",
  effects: "✨",
  anime: "🍒"
};

const FOLDER_LABELS: Record<string, string> = {
  main: "PRINCIPAL",
  general: "GENERAL",
  ff: "FF",
  economy: "ECONOMY",
  gacha: "GACHA",
  download: "DOWNLOAD",
  tools: "TOOLS"
};

const FOLDER_ORDER = [
  "main",
  "general",
  "admin",
  "ff",
  "economy",
  "gacha",
  "fun",
  "group",
  "store",
  "profile",
  "stickers",
  "play",
  "download",
  "logo",
  "tools",
  "effects",
  "anime"
];

const FOLDER_RANK = new Map<string, number>(FOLDER_ORDER.map((k, i) => [k, i]));

const CONTEXT_INFO = {
  forwardingScore: 1,
  isForwarded: true,
  forwardedNewsletterMessageInfo: {
    newsletterJid: "120363403176894973@newsletter",
    newsletterName: "✰ Midnight - Official Channel",
    serverMessageId: -1
  }
};

function getFolderName(filePath: string): string {
  const parentDir = path.basename(path.dirname(filePath)).replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  const clean = normalizeKey(parentDir);
  if (!clean || clean === "commands" || clean === "comandos" || clean === "plugins") {
    return "general";
  }
  return clean;
}

interface MenuCache {
  size: number;
  prefix: string;
  normalTotal: number;
  sortedNormalKeys: string[];
  availableText: string;
  normalFullBody: string;
  categoryBodies: Map<string, string>;
}

let menuCache: MenuCache | null = null;
let cachedImageBuffer: Buffer | null = null;
let cachedImageUrl = "";
let imageFetchPromise: Promise<Buffer | null> | null = null;

function buildMenuCache(usedPrefix: string): MenuCache {
  const normalCats = new Map<string, { sortKey: string; commandChain: string; desc: string }[]>();
  let normalTotal = 0;

  for (const [filePath, entry] of registry.entries()) {
    const plugin = entry?.cmd;
    if (!plugin) continue;

    const names = Array.isArray(plugin.command) ? plugin.command : [];
    if (names.length === 0) continue;

    const folderCat = getFolderName(filePath);
    if (folderCat === "owner" || Boolean(plugin.owner) || folderCat === "nsfw") continue;

    const mainCmd = names[0];
    const alias = names[1];
    const commandChain = alias
      ? `*${usedPrefix}${mainCmd}* › *${usedPrefix}${alias}*`
      : `*${usedPrefix}${mainCmd}*`;

    const desc = String(plugin.description || "Sin descripción disponible.").trim();

    let bucket = normalCats.get(folderCat);
    if (!bucket) {
      bucket = [];
      normalCats.set(folderCat, bucket);
    }
    bucket.push({ sortKey: mainCmd, commandChain, desc });
    normalTotal++;
  }

  const sortedNormalKeys = Array.from(normalCats.keys()).sort((a, b) => {
    const idxA = FOLDER_RANK.get(a);
    const idxB = FOLDER_RANK.get(b);
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return a.localeCompare(b);
  });

  const categoryBodies = new Map<string, string>();
  const catLines: string[] = [];
  const sections: string[] = [];

  for (let i = 0; i < sortedNormalKeys.length; i++) {
    const k = sortedNormalKeys[i];
    const entries = normalCats.get(k)!;
    entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const icon = FOLDER_ICONS[k] || "🎀";
    const label = FOLDER_LABELS[k] || k.toUpperCase();

    const blocks = new Array<string>(entries.length);
    for (let j = 0; j < entries.length; j++) {
      const e = entries[j];
      blocks[j] = `݃ㅤ읬ㅤׅ🌸ึ̫ ${e.commandChain}\n> ${e.desc}`;
    }

    const sectionText = `   ⌗ ${icon} ׂ̼⃨ ⋮ *${label}*\n\n${blocks.join("\n")}`;
    categoryBodies.set(k, sectionText);
    catLines.push(`   ⌗ ${icon} ׂ̼⃨ ⋮  *${usedPrefix}menu ${k}*`);
    sections.push(sectionText);
  }

  const normalFullBody =
    `ᗜᗜ 🧸 *Menú Disponible*\n\n` +
    `${catLines.join("\n")}\n\n` +
    `${sections.join("\n\n")}`;

  return {
    size: registry.size,
    prefix: usedPrefix,
    normalTotal,
    sortedNormalKeys,
    availableText: sortedNormalKeys.map((k) => `*${k}*`).join(", "),
    normalFullBody,
    categoryBodies
  };
}

function getMenuCache(usedPrefix: string): MenuCache {
  if (!menuCache || menuCache.size !== registry.size || menuCache.prefix !== usedPrefix) {
    menuCache = buildMenuCache(usedPrefix);
  }
  return menuCache;
}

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
  command: ["menu", "help", "comandos", "allmenu"],
  example: "menu",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, args = [], settings } = ctx;

    const s = settings as Record<string, any>;
    const botAvatar = s?.banner || "";
    const rawBody = (ctx.text || "").trim();
    const cache = getMenuCache(usedPrefix);
    const requestedRaw = normalizeKey(rawBody || args.join(" "));

    void sock.sendMessage(chat, { react: { text: "🎀", key: msg.key } }).catch(() => null);

    let bodySection: string;
    const totalVisibleCommands = cache.normalTotal;

    if (requestedRaw) {
      const catBody = cache.categoryBodies.get(requestedRaw);
      if (!catBody) {
        return ctx.reply(
          `✰ La categoría *${requestedRaw}* no existe o no tiene comandos.\n> Disponibles: ${cache.availableText}`
        );
      }
      bodySection = catBody;
    } else {
      bodySection = cache.normalFullBody;
    }

    const botName = s?.name || "Arlette-Bot";
    const devName = s?.dev || "Melody";
    const botVersion = s?.version || "2.0";
    const coinName = s?.coin || "Sweets";
    const userName = (msg?.pushName || "Usuario").trim();
    const greeting = getGreeting();

    const now = new Date();
    const fecha = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
    const totalUsers = (db.getStats()?.totalUsers || 0).toLocaleString("en-US");

    const caption = (
      `🌟ᩙ͚   ⠞  ¡Hola, ${greeting} *${userName}*!\n` +
      `Soy *${botName}*, aquí está mi lista de comandos para ti:\n` +
      `𓈒     ֯     ִ ⏝͜︶  𓈒       ׄ    ִ   𖩤⚓𖩣 𓈒\n\n` +
      `⃞̨࣪▒ 🎀̨ᩧ Owner: *${devName}*\n` +
      `⃞̨࣪▒ 🩰̨ᩧ Prefix Activo:  ﹙ *${usedPrefix}* ﹚\n` +
      `⃞̨࣪▒ 🦢̨ᩧ Comandos:  *${totalVisibleCommands}*\n` +
      `⃞̨࣪▒ 🪞̨ᩧ Usuarios:  *${totalUsers}*\n` +
      `⃞̨࣪▒ 🍰̨ᩧ Moneda:  *${coinName}*\n` +
      `⃞̨࣪▒ 🌸̨ᩧ Versión:  *${botVersion}*\n` +
      `⃞̨࣪▒ 📅̨ᩧ Fecha:  *${fecha}*\n${readMore}\n` +
      `⏜᷼͡︵   𐂯᪲ㅤׅㅤׄ🦇ິ︬ㅤׄㅤ𐂯᪲ㅤׅㅤ︵᷼͡⏜\n\n` +
      `${bodySection}`
    ).trimEnd();

    const sendMenu = async (imgBuffer: Buffer | null) => {
      try {
        if (imgBuffer) {
          await sock.sendMessage(
            chat,
            { image: imgBuffer, caption, contextInfo: CONTEXT_INFO },
            { quoted: msg }
          );
          return;
        }
      } catch (err) {
        console.error("Error al enviar imagen del menú, enviando solo texto:", err);
      }

      try {
        await sock.sendMessage(
          chat,
          { text: caption, contextInfo: CONTEXT_INFO },
          { quoted: msg }
        );
      } catch (err) {
        console.error("Error al enviar texto del menú:", err);
      }
    };

    try {
      const imgBuffer =
        cachedImageBuffer && cachedImageUrl === botAvatar
          ? cachedImageBuffer
          : botAvatar
            ? await getBannerBuffer(botAvatar)
            : null;

      await sendMenu(imgBuffer);
    } catch (err) {
      console.error("Error al cargar el banner del menú:", err);
      await sendMenu(null);
    }
  }
};
