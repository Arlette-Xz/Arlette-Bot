import path from "node:path";
import type { Context } from "#context";
import { registry } from "#loader";
import { db } from "#db";

const readMore = String.fromCharCode(8206).repeat(4001);

const NORMAL_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const SANS_CHARS = [
  "𝖠","𝖡","𝖢","𝖣","𝖤","𝖥","𝖦","𝖧","𝖨","𝖩","𝖪","𝖫","𝖬","𝖭","𝖮","𝖯","𝖰","𝖱","𝖲","𝖳","𝖴","𝖵","𝖶","𝖷","𝖸","𝖹",
  "𝖺","𝖻","𝖼","𝖽","𝖾","𝖿","𝗀","𝗁","𝗂","𝗃","𝗄","𝗅","𝗆","𝗇","𝗈","𝗉","𝗊","𝗋","𝗌","𝗍","𝗎","𝗏","𝗐","𝗑","𝗒","𝗓",
  "𝟢","𝟣","𝟤","𝟥","𝟦","𝟧","𝟨","𝟩","𝟪","𝟫"
];

const SANS_MAP = new Map<string, string>();
for (let i = 0; i < NORMAL_CHARS.length; i++) {
  if (SANS_CHARS[i]) SANS_MAP.set(NORMAL_CHARS[i], SANS_CHARS[i]);
}

function toSansFont(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += SANS_MAP.get(ch) ?? ch;
  }
  return out;
}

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
  ff: "🩷",
  economy: "🍰",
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
  anime: "🍒",
  owner: "👑"
};

const FOLDER_LABELS: Record<string, string> = {
  main: "PRINCIPAL",
  general: "GENERAL",
  download: "DOWNLOAD",
  tools: "TOOLS",
  owner: "OWNER"
};

const FOLDER_ORDER = [
  "main",
  "general",
  "admin",
  "ff",
  "economy",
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
  "anime",
  "owner"
];

const FOLDER_RANK = new Map<string, number>(FOLDER_ORDER.map((k, i) => [k, i]));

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
  ownerTotal: number;
  sortedNormalKeys: string[];
  normalCatLines: string;
  normalFullBody: string;
  ownerBody: string;
  categoryBodies: Map<string, string>;
}

let menuCache: MenuCache | null = null;
let cachedImageBuffer: Buffer | null = null;
let cachedImageUrl = "";
let imageFetchPromise: Promise<Buffer | null> | null = null;

function buildMenuCache(usedPrefix: string): MenuCache {
  const normalCats = new Map<string, { sortKey: string; block: string }[]>();
  const ownerEntries: { sortKey: string; block: string }[] = [];
  let normalTotal = 0;
  let ownerTotal = 0;

  for (const [filePath, entry] of registry.entries()) {
    const plugin = entry?.cmd;
    if (!plugin) continue;

    const names = Array.isArray(plugin.command) ? plugin.command : [];
    if (names.length === 0) continue;

    const folderCat = getFolderName(filePath);
    if (folderCat === "nsfw") continue;

    const isOwnerItem = folderCat === "owner" || Boolean(plugin.owner);

    const mainCmd = names[0];
    const alias = names[1];
    const commandChain = alias
      ? `*${usedPrefix}${mainCmd}* › *${usedPrefix}${alias}*`
      : `*${usedPrefix}${mainCmd}*`;

    const desc = toSansFont(String(plugin.description || "Sin descripción disponible.").trim());
    const formattedEntry =
      `݃ㅤ읬ㅤׅ🌸ึ̫ ${commandChain}\n` +
      `> ${desc}`;

    if (isOwnerItem) {
      ownerEntries.push({ sortKey: mainCmd, block: formattedEntry });
      ownerTotal++;
    } else {
      let bucket = normalCats.get(folderCat);
      if (!bucket) {
        bucket = [];
        normalCats.set(folderCat, bucket);
      }
      bucket.push({ sortKey: mainCmd, block: formattedEntry });
      normalTotal++;
    }
  }

  const sortedNormalKeys = Array.from(normalCats.keys()).sort((a, b) => {
    const idxA = FOLDER_RANK.get(a);
    const idxB = FOLDER_RANK.get(b);
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return a.localeCompare(b);
  });

  ownerEntries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const ownerBody = `   ⌗ 👑 ׂ̼⃨ ⋮ *OWNER*\n\n${ownerEntries.map((e) => e.block).join("\n")}`;

  const categoryBodies = new Map<string, string>();
  const catLines: string[] = [];
  const sections: string[] = [];

  for (let i = 0; i < sortedNormalKeys.length; i++) {
    const k = sortedNormalKeys[i];
    const entries = normalCats.get(k)!;
    entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const icon = FOLDER_ICONS[k] || "🎀";
    const label = FOLDER_LABELS[k] || k.toUpperCase();
    const sectionText = `   ⌗ ${icon} ׂ̼⃨ ⋮ *${label}*\n\n${entries.map((e) => e.block).join("\n")}`;

    categoryBodies.set(k, sectionText);
    catLines.push(`   ⌗ ${icon} ׂ̼⃨ ⋮  *${usedPrefix}𝗆𝖾𝗇𝗎 ${toSansFont(k)}*`);
    sections.push(sectionText);
  }

  const normalFullBody =
    `ᗜᗜ 🧸 𝗠𝗲𝗻𝘂́ 𝗗𝗶𝘀𝗽𝗼𝗻𝗶𝗯𝗹𝗲̮ㅤׅ𑇛\n\n` +
    `${catLines.join("\n")}\n\n` +
    `${sections.join("\n\n")}`;

  return {
    size: registry.size,
    prefix: usedPrefix,
    normalTotal,
    ownerTotal,
    sortedNormalKeys,
    normalCatLines: catLines.join("\n"),
    normalFullBody,
    ownerBody,
    categoryBodies
  };
}

function getMenuCache(usedPrefix: string): MenuCache {
  if (!menuCache || menuCache.size !== registry.size || menuCache.prefix !== usedPrefix) {
    menuCache = buildMenuCache(usedPrefix);
  }
  return menuCache;
}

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
  command: ["menu", "help", "comandos", "allmenu", "menu2", "ownermenu"],
  description: "Muestra la lista de comandos disponibles del bot.",
  example: "menu",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, args = [], settings } = ctx;

    const rawBody = (ctx.text || "").trim();
    const invoked = normalizeKey(ctx.commandName || "");
    const isMenu2 = invoked === "menu2" || invoked === "ownermenu";

    const cache = getMenuCache(usedPrefix);
    const requestedRaw = normalizeKey(rawBody || args.join(" "));

    let bodySection: string;
    let totalVisibleCommands: number;

    if (isMenu2) {
      bodySection = cache.ownerBody;
      totalVisibleCommands = cache.ownerTotal;
    } else if (requestedRaw) {
      const catBody = cache.categoryBodies.get(requestedRaw);
      if (!catBody) {
        const available = cache.sortedNormalKeys.map((k) => `*${k}*`).join(", ");
        return ctx.reply(
          `✰ La categoría *${requestedRaw}* no existe o no tiene comandos.\n> Disponibles: ${available}`
        );
      }
      bodySection = catBody;
      totalVisibleCommands = cache.normalTotal;
    } else {
      bodySection = cache.normalFullBody;
      totalVisibleCommands = cache.normalTotal;
    }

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

    const caption = (
      `🌟ᩙ͚   ⠞  ¡🅷𝗈𝗅α , ${greeting} *${userName}*!\n` +
      `Soy *${botName}*, α𝗊uί esƚά mι lιsƚα de comαndos pαɾα ƚι :\n` +
      `𓈒     ֯     ִ ⏝͜︶  𓈒       ׄ    ִ   𖩤⚓𖩣 𓈒\n\n` +
      `⃞̨࣪▒ 🎀̨ᩧ 𝗢𝗐𝗇𝖾𝗿 : *${devName}*\n` +
      `⃞̨࣪▒ 🩰̨ᩧ 𝗣𝗋𝖾𝖿𝗶𝘅 𝗔𝖼𝗍𝗂𝗏𝗈:  ﹙ *${usedPrefix}* ﹚\n` +
      `⃞̨࣪▒ 🦢̨ᩧ 𝗖𝗈𝗺𝗮𝗇𝖽𝗈𝘀:  *${totalVisibleCommands}*\n` +
      `⃞̨࣪▒ 🪞̨ᩧ 𝗨𝘀𝗎𝖺𝗋𝗂𝗈𝘀:  *${totalUsers}*\n` +
      `⃞̨࣪▒ 🍰̨ᩧ 𝗠𝗈𝗇𝖾𝖽𝖺:  *${coinName}*\n` +
      `⃞̨࣪▒ 🌸̨ᩧ 𝗩𝖾𝗋𝗌𝗂𝗈́𝗇:  *${botVersion}*\n` +
      `⃞̨࣪▒ 📅̨ᩧ 𝗙𝖾𝖼𝗁𝖺:  *${fecha}*\n${readMore}\n` +
      `⏜᷼͡︵   𐂯᪲ㅤׅㅤׄ🦇ິ︬ㅤׄㅤ𐂯᪲ㅤׅㅤ︵᷼͡⏜\n\n` +
      `${bodySection}`
    ).trimEnd();

    if (botAvatar) {
      const imgBuffer = await getBannerBuffer(botAvatar);
      if (imgBuffer) {
        await sock
          .sendMessage(chat, { image: imgBuffer, caption }, { quoted: msg })
          .catch(() => sock.sendMessage(chat, { text: caption }, { quoted: msg }).catch(() => null));
        return;
      }
    }

    await sock.sendMessage(chat, { text: caption }, { quoted: msg }).catch(() => null);
  }
};
