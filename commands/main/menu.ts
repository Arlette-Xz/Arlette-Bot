import path from "node:path";
import { registry } from "#loader";
import { db } from "#db";

const readMore = String.fromCharCode(8206).repeat(4001);

function toSansFont(text: string): string {
  const normal = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const sans = [
    "𝖠","𝖡","𝖢","𝖣","𝖤","𝖥","𝖦","𝖧","𝖨","𝖩","𝖪","𝖫","𝖬","𝖭","𝖮","𝖯","𝖰","𝖱","𝖲","𝖳","𝖴","𝖵","𝖶","𝖷","𝖸","𝖹",
    "𝖺","𝖻","𝖼","𝖽","𝖾","𝖿","𝗀","𝗁","𝗂","𝗃","𝗄","𝗅","𝗆","𝗇","𝗈","𝗉","𝗊","𝗋","𝗌","𝗍","𝗎","𝗏","𝗐","𝗑","𝗒","𝗓",
    "𝟢","𝟣","𝟤","𝟥","𝟦","𝟧","𝟨","𝟩","𝟪","𝟫"
  ];
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const idx = normal.indexOf(text[i]);
    out += idx !== -1 ? sans[idx] : text[i];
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
  nsfw: "🔞",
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
  "nsfw",
  "owner"
];

function getFolderName(filePath: string): string {
  const parentDir = path.basename(path.dirname(filePath)).replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  const clean = normalizeKey(parentDir);
  if (!clean || clean === "commands" || clean === "comandos" || clean === "plugins") {
    return "general";
  }
  return clean;
}

export default {
  command: ["menu", "help", "comandos", "allmenu", "menu2", "ownermenu"],
  description: "Muestra la lista de comandos disponibles del bot.",
  example: "menu",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, args = [], settings } = ctx;

    const rawBody = (ctx.text || "").trim();
    const invoked = normalizeKey(
      (msg?.message?.conversation || "").split(/\s+/)[0]?.slice(usedPrefix.length) || ""
    );
    const isMenu2 = invoked === "menu2" || invoked === "ownermenu";

    const s = settings as any;
    const botName = s?.name || "Arlette-Bot";
    const botAvatar = s?.banner || "";
    const devName = s?.dev || "Melody";
    const botVersion = s?.version || "2.0";
    const coinName = s?.coin || "Sweets";
    const userName = (msg?.pushName || "Usuario").trim();
    const greeting = getGreeting();

    const now = new Date();
    const fecha = now.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
    const stats = db.getStats();
    const totalUsers = (stats?.totalUsers || 0).toLocaleString("en-US");

    const categoriesMap = new Map<string, { sortKey: string; block: string }[]>();
    let totalVisibleCommands = 0;

    for (const [filePath, entry] of registry.entries()) {
      const plugin = entry?.cmd;
      if (!plugin) continue;

      const folderCat = getFolderName(filePath);
      const isOwnerItem = folderCat === "owner" || Boolean(plugin.owner);

      if (isMenu2 ? !isOwnerItem : isOwnerItem) continue;

      const names = Array.isArray(plugin.command) ? plugin.command : [];
      if (names.length === 0) continue;

      const mainCmd = names[0];
      const aliases = names.slice(1, 2);
      const commandChain =
        aliases.length > 0
          ? `*${usedPrefix}${mainCmd}* › *${usedPrefix}${aliases[0]}*`
          : `*${usedPrefix}${mainCmd}*`;

      const desc = toSansFont(String(plugin.description || "Sin descripción disponible.").trim());
      const formattedEntry =
        `݃ㅤ읬ㅤׅ🌸ึ̫ ${commandChain}\n` +
        `> ${desc}`;

      const targetCat = isMenu2 ? "owner" : folderCat;
      if (!categoriesMap.has(targetCat)) {
        categoriesMap.set(targetCat, []);
      }
      categoriesMap.get(targetCat)!.push({ sortKey: mainCmd, block: formattedEntry });
      totalVisibleCommands++;
    }

    const sortedCategoryKeys = Array.from(categoriesMap.keys()).sort((a, b) => {
      const idxA = FOLDER_ORDER.indexOf(a);
      const idxB = FOLDER_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    const requestedRaw = normalizeKey(rawBody || args.join(" "));

    let bodySection = "";

    if (isMenu2) {
      const entries = categoriesMap.get("owner") || [];
      entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      bodySection = `   ⌗ 👑 ׂ̼⃨ ⋮ *OWNER*\n\n${entries.map((e) => e.block).join("\n")}`;
    } else if (requestedRaw) {
      if (!categoriesMap.has(requestedRaw)) {
        const available = sortedCategoryKeys.map((k) => `*${k}*`).join(", ");
        return ctx.reply(
          `✰ La categoría *${requestedRaw}* no existe o no tiene comandos.\n> Disponibles: ${available}`
        );
      }
      const entries = categoriesMap.get(requestedRaw)!;
      entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      const icon = FOLDER_ICONS[requestedRaw] || "🎀";
      const label = FOLDER_LABELS[requestedRaw] || requestedRaw.toUpperCase();
      bodySection = `   ⌗ ${icon} ׂ̼⃨ ⋮ *${label}*\n\n${entries.map((e) => e.block).join("\n")}`;
    } else {
      const catLines = sortedCategoryKeys.map((k) => {
        const icon = FOLDER_ICONS[k] || "🎀";
        return `   ⌗ ${icon} ׂ̼⃨ ⋮  *${usedPrefix}𝗆𝖾𝗇𝗎 ${toSansFont(k)}*`;
      });

      const sections: string[] = [];
      for (const k of sortedCategoryKeys) {
        const entries = categoriesMap.get(k)!;
        entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
        const icon = FOLDER_ICONS[k] || "🎀";
        const label = FOLDER_LABELS[k] || k.toUpperCase();
        sections.push(
          `   ⌗ ${icon} ׂ̼⃨ ⋮ *${label}*\n\n${entries.map((e) => e.block).join("\n")}`
        );
      }

      bodySection =
        `ᗜᗜ 🧸 𝗠𝗲𝗻𝘂́ 𝗗𝗶𝘀𝗽𝗼𝗻𝗶𝗯𝗹𝗲̮ㅤׅ𑇛\n\n` +
        `${catLines.join("\n")}\n\n` +
        `${sections.join("\n\n")}`;
    }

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
      sock
        .sendMessage(chat, { image: { url: botAvatar }, caption }, { quoted: msg })
        .catch(() => sock.sendMessage(chat, { text: caption }, { quoted: msg }).catch(() => null));
      return;
    }

    sock.sendMessage(chat, { text: caption }, { quoted: msg }).catch(() => null);
  }
};
