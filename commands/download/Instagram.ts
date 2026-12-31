import fs from "node:fs/promises";
import path from "node:path";
import { settings } from "#settings";

const REQUEST_TIMEOUT_MS = 35_000;
const API_TIMEOUT_MS = 25_000;
const MAX_MEDIA = 10;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const INSTAGRAM_APP_ID = "936619743392459";

/**
 * Formatos aceptados:
 * - https://www.instagram.com/p|reel|reels|tv/CODE
 * - instagram.com/... (sin https)
 * - m.instagram.com / instagr.am
 * - instagram.com/usuario/p|reel/CODE
 * - solo el shortcode: ABC123xyz
 */
const INSTAGRAM_URL_RE =
  /(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/(?:[A-Za-z0-9._]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i;

const ANY_IG_URL_RE =
  /(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/[^\s<>"']+/i;

/** Solo el código del post (11 chars típicos, pero aceptamos 5–20) */
const SHORTCODE_ONLY_RE = /^([A-Za-z0-9_-]{5,20})$/;

type InstagramMedia = {
  type: "image" | "video";
  url: string;
};

function getHeaders(cookie = ""): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    Accept: "application/json, text/html, */*",
    "X-IG-App-ID": INSTAGRAM_APP_ID,
    "X-Requested-With": "XMLHttpRequest",
    Referer: "https://www.instagram.com/"
  };

  if (cookie) headers.Cookie = cookie;
  return headers;
}

async function getInstagramCookie(): Promise<string> {
  const fromEnv = String(process.env.INSTAGRAM_COOKIE || "").trim();
  if (fromEnv) return fromEnv;

  const envPaths = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../../.env")
  ];

  for (const envPath of envPaths) {
    try {
      const content = await fs.readFile(envPath, "utf8");
      const line = content
        .split(/\r?\n/)
        .find((item) => /^\s*INSTAGRAM_COOKIE\s*=/.test(item));

      if (!line) continue;

      let value = line.slice(line.indexOf("=") + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (value) return value;
    } catch {}
  }

  return "";
}

function normalizeUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/&amp;/g, "&").replace(/\\u0026/g, "&").trim();
}

/** Quita caracteres invisibles que WhatsApp/IG a veces pegan */
function cleanText(value: string): string {
  return String(value || "")
    .replace(/[\u200B-\u200D\uFEFF\u00A0\u2060]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function bestCandidate(items: any[]): any {
  if (!Array.isArray(items) || !items.length) return null;
  return [...items].sort((a, b) => {
    const aSize = Number(a?.width || 0) * Number(a?.height || 0);
    const bSize = Number(b?.width || 0) * Number(b?.height || 0);
    return bSize - aSize;
  })[0];
}

function extractMedia(root: any): InstagramMedia[] {
  const output: InstagramMedia[] = [];
  const seen = new Set<string>();
  const visited = new Set<object>();

  const add = (type: InstagramMedia["type"], rawUrl: unknown) => {
    const url = normalizeUrl(rawUrl);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    output.push({ type, url });
  };

  const walk = (value: any, depth = 0): void => {
    if (!value || typeof value !== "object" || depth > 22) return;
    if (visited.has(value)) return;
    visited.add(value);

    if (Array.isArray(value)) {
      for (const child of value) walk(child, depth + 1);
      return;
    }

    const video = bestCandidate(value.video_versions || value.videoVersions || []);
    if (video?.url) add("video", video.url);
    else if (typeof value.video_url === "string") add("video", value.video_url);

    const image = bestCandidate(value.image_versions2?.candidates || []);
    if (image?.url && !video?.url && !value.video_url) add("image", image.url);
    else if (typeof value.display_url === "string" && !video?.url && !value.video_url) {
      add("image", value.display_url);
    }

    for (const [key, child] of Object.entries(value)) {
      if (key === "video_versions" || key === "image_versions2") continue;
      walk(child, depth + 1);
    }
  };

  walk(root);
  return output.slice(0, MAX_MEDIA);
}

function extractEmbeddedJson(html: string): any[] {
  const values: any[] = [];
  const patterns = [
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/gi
  ];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(html)) !== null) {
      try {
        values.push(JSON.parse(match[1]));
      } catch {}
    }
  }

  const shared = html.match(/window\._sharedData\s*=\s*({[\s\S]*?});<\/script>/);
  if (shared?.[1]) {
    try {
      values.push(JSON.parse(shared[1]));
    } catch {}
  }

  const additional = html.match(
    /window\.__additionalDataLoaded\([^,]+,\s*({[\s\S]*?})\s*\);/
  );
  if (additional?.[1]) {
    try {
      values.push(JSON.parse(additional[1]));
    } catch {}
  }

  return values;
}

function extractOpenGraphMedia(html: string): InstagramMedia[] {
  const video = html.match(
    /<meta[^>]+property=["']og:video(?::secure_url)?["'][^>]+content=["']([^"']+)/i
  );
  const image = html.match(
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i
  );

  if (video?.[1]) return [{ type: "video", url: normalizeUrl(video[1]) }];
  if (image?.[1]) return [{ type: "image", url: normalizeUrl(image[1]) }];
  return [];
}

/** Scraper original (fallback) */
async function fetchInstagramMediaScraper(
  shortcode: string,
  cookie: string
): Promise<InstagramMedia[]> {
  const headers = getHeaders(cookie);

  try {
    const apiResponse = await fetch(
      `https://www.instagram.com/api/v1/media/shortcode/${shortcode}/`,
      {
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      }
    );

    if (apiResponse.ok) {
      const apiJson: any = await apiResponse.json();
      const media = extractMedia(apiJson);
      if (media.length) return media;
    }
  } catch {}

  const pageResponse = await fetch(`https://www.instagram.com/p/${shortcode}/`, {
    headers: { ...headers, Accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  if (!pageResponse.ok) {
    throw new Error(`Instagram respondió HTTP ${pageResponse.status}`);
  }

  const html = await pageResponse.text();
  const media: InstagramMedia[] = [];

  for (const embedded of extractEmbeddedJson(html)) {
    media.push(...extractMedia(embedded));
    if (media.length >= MAX_MEDIA) break;
  }

  const unique = [...new Map(media.map((item) => [item.url, item])).values()];
  if (unique.length) return unique.slice(0, MAX_MEDIA);

  const openGraph = extractOpenGraphMedia(html);
  if (openGraph.length) return openGraph;

  throw new Error(
    "No se encontró contenido descargable. La publicación puede ser privada o Instagram puede estar limitando el acceso."
  );
}

function guessTypeFromUrlOrMime(url: string, mime?: string): "image" | "video" {
  const m = String(mime || "").toLowerCase();
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("image/")) return "image";
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return "video";
  if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(url)) return "image";
  // Instagram CDN videos often have no extension
  if (/\/v\/t\d+|video|mp4/i.test(url)) return "video";
  return "image";
}

function collectUrlsFromApiPayload(payload: any): InstagramMedia[] {
  const out: InstagramMedia[] = [];
  const seen = new Set<string>();

  const push = (raw: unknown, mime?: string) => {
    const url = normalizeUrl(raw);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return;
    // Filtra URLs basura tipo "https://snapsave.app&dl=1"
    if (!url.includes(".") || /snapsave\.app&/i.test(url)) return;
    seen.add(url);
    out.push({ type: guessTypeFromUrlOrMime(url, mime), url });
  };

  if (!payload || typeof payload !== "object") return out;

  const data = payload.data ?? payload.result ?? payload;
  if (!data) return out;

  // Sylphy: data.dl_url + data.mimetype
  if (data.dl_url) push(data.dl_url, data.mimetype);
  if (data.dl) push(data.dl, data.mimetype || data.type);
  if (data.url) push(data.url, data.mimetype || data.type);
  if (data.video) push(data.video, "video/mp4");
  if (data.video_url) push(data.video_url, "video/mp4");
  if (data.image) push(data.image, "image/jpeg");
  if (data.image_url) push(data.image_url, "image/jpeg");
  if (data.thumb) push(data.thumb, "image/jpeg");

  // Arrays: media / urls / images / videos
  for (const key of ["media", "medias", "urls", "images", "videos", "download"]) {
    const list = data[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === "string") push(item);
      else if (item && typeof item === "object") {
        push(item.url || item.dl || item.dl_url || item.link, item.mimetype || item.type);
      }
    }
  }

  return out.slice(0, MAX_MEDIA);
}

/** API externa (Sylphy → Alyacore) */
async function fetchInstagramMediaApi(postUrl: string): Promise<InstagramMedia[]> {
  const encoded = encodeURIComponent(postUrl);

  // 1) Sylphy
  try {
    const key = settings.apis.sylphy?.key || "";
    const base = settings.apis.sylphy?.url || "https://sylphyy.xyz";
    const res = await fetch(
      `${base}/download/instagram?url=${encoded}${key ? `&api_key=${encodeURIComponent(key)}` : ""}`,
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(API_TIMEOUT_MS)
      }
    );
    if (res.ok) {
      const json: any = await res.json();
      if (json?.status || json?.success) {
        const media = collectUrlsFromApiPayload(json);
        if (media.length) return media;
      }
    }
  } catch {}

  // 2) Alyacore
  try {
    const key = settings.apis.alyacore?.key || "";
    const base = settings.apis.alyacore?.url || "https://api.alyacore.xyz";
    const res = await fetch(
      `${base}/dl/instagram?url=${encoded}${key ? `&key=${encodeURIComponent(key)}` : ""}`,
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(API_TIMEOUT_MS)
      }
    );
    if (res.ok) {
      const json: any = await res.json();
      if (json?.status || json?.success) {
        const media = collectUrlsFromApiPayload(json);
        if (media.length) return media;
      }
    }
  } catch {}

  // 3) Stellarwa
  try {
    const key = settings.apis.stellarwa?.key || "";
    const base = settings.apis.stellarwa?.url || "https://api.stellarwa.xyz";
    const res = await fetch(
      `${base}/dl/instagram?url=${encoded}${key ? `&key=${encodeURIComponent(key)}` : ""}`,
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(API_TIMEOUT_MS)
      }
    );
    if (res.ok) {
      const json: any = await res.json();
      if (json?.status || json?.success) {
        const media = collectUrlsFromApiPayload(json);
        if (media.length) return media;
      }
    }
  } catch {}

  return [];
}

/** Primero API, si falla usa el scraper */
async function fetchInstagramMedia(
  shortcode: string,
  cookie: string
): Promise<InstagramMedia[]> {
  const postUrl = `https://www.instagram.com/p/${shortcode}/`;

  try {
    const fromApi = await fetchInstagramMediaApi(postUrl);
    if (fromApi.length) return fromApi;
  } catch {}

  return fetchInstagramMediaScraper(shortcode, cookie);
}

async function downloadInstagramMedia(item: InstagramMedia): Promise<Buffer> {
  const response = await fetch(item.url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      Referer: "https://www.instagram.com/"
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  if (!response.ok) throw new Error(`Error al descargar el archivo: HTTP ${response.status}`);

  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > MAX_FILE_SIZE) throw new Error("El archivo supera el límite de 50 MB.");

  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error("Instagram devolvió un archivo vacío.");
  if (buffer.length > MAX_FILE_SIZE) throw new Error("El archivo supera el límite de 50 MB.");
  return buffer;
}

/** Texto del mensaje citado (si el usuario responde a un link) */
function getQuotedText(msg: any): string {
  try {
    const ctx =
      msg?.message?.extendedTextMessage?.contextInfo ||
      msg?.message?.imageMessage?.contextInfo ||
      msg?.message?.videoMessage?.contextInfo ||
      msg?.message?.documentMessage?.contextInfo;

    const quoted = ctx?.quotedMessage;
    if (!quoted) return "";

    if (quoted.conversation) return String(quoted.conversation);
    if (quoted.extendedTextMessage?.text) return String(quoted.extendedTextMessage.text);
    if (quoted.imageMessage?.caption) return String(quoted.imageMessage.caption);
    if (quoted.videoMessage?.caption) return String(quoted.videoMessage.caption);
    if (quoted.documentMessage?.caption) return String(quoted.documentMessage.caption);
  } catch {}
  return "";
}

/** Extrae shortcode desde texto libre (comando, args o mensaje citado) */
function extractShortcode(...sources: string[]): string | null {
  for (const raw of sources) {
    const text = cleanText(raw);
    if (!text) continue;

    // 1) URL completa
    let match = text.match(INSTAGRAM_URL_RE);
    if (match?.[1]) return match[1];

    // 2) Cualquier URL de IG y re-parsear
    const any = text.match(ANY_IG_URL_RE);
    if (any?.[0]) {
      match = any[0].match(INSTAGRAM_URL_RE);
      if (match?.[1]) return match[1];
    }

    // 3) Solo el shortcode
    const only = text.match(SHORTCODE_ONLY_RE);
    if (only?.[1]) return only[1];

    // 4) Shortcode suelto (mezcla letras y números)
    const loose = text.match(/\b([A-Za-z0-9_-]{8,15})\b/);
    if (loose?.[1] && /[A-Za-z]/.test(loose[1]) && /\d/.test(loose[1])) {
      return loose[1];
    }
  }
  return null;
}

export default {
  command: ["ig", "instagram", "igdl"],
  description: "Descarga fotos, Reels y carruseles de Instagram",
  example: "ig https://www.instagram.com/reel/XXXXXXXX/",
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
      const fromText = String(melody.text ?? "").trim();
      const fromArgs = Array.isArray(melody.args) ? melody.args.join(" ") : "";
      const fromQuoted = getQuotedText(msg);

      const rawBody =
        msg?.message?.conversation ||
        msg?.message?.extendedTextMessage?.text ||
        msg?.message?.imageMessage?.caption ||
        msg?.message?.videoMessage?.caption ||
        "";

      const shortcode = extractShortcode(fromText, fromArgs, fromQuoted, rawBody);

      if (!shortcode) {
        const seen = cleanText(fromText || fromArgs || fromQuoted || rawBody);
        const preview = seen
          ? `\n\n> Texto recibido: \`${seen.slice(0, 120)}${seen.length > 120 ? "…" : ""}\``
          : `\n\n> No llegó ningún texto después del comando.`;

        return melody.reply(
          `ᗜᗜ ׂ₎📸ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el enlace de Instagram que deseas descargar.\n\n` +
            `Usa *todo en un solo mensaje*:\n` +
            `\`.ig https://www.instagram.com/reel/XXXXX/\`\n` +
            `\`.ig https://www.instagram.com/p/XXXXX/\`\n\n` +
            `O *responde* a un mensaje con el link y escribe \`.ig\`.` +
            preview
        );
      }

      const cookie = await getInstagramCookie();
      const media = await fetchInstagramMedia(shortcode, cookie);

      if (!media.length) throw new Error("No se encontró contenido descargable.");

      const caption = (
        `ㅤㅤㅤ᧔ ׄ ⊹ ︵✿︵ ⊹ ׅ  ᧓\n\n` +
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *INSTAGRAM DOWNLOADER*\n\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗣𝗹𝗮𝘁𝗮𝗳𝗼𝗿𝗺𝗮: Instagram\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝗿𝗰𝗵𝗶𝘃𝗼𝘀: ${media.length}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗧𝗶𝗽𝗼: ${media.length > 1 ? "Carrusel" : media[0].type === "video" ? "Vídeo" : "Imagen"}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗻𝗸: https://www.instagram.com/p/${shortcode}/\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗖𝗿𝗲𝗱𝗶𝘁𝗼: By 𝕱𝖊𝖗𝖓𝖆𝖓𝖉𝖔`
      ).trimEnd();

      for (let index = 0; index < media.length; index++) {
        const item = media[index];
        const buffer = await downloadInstagramMedia(item);
        const fileCaption = index === 0 ? caption : undefined;

        if (item.type === "video") {
          await sock.sendMessage(
            chat,
            {
              video: buffer,
              mimetype: "video/mp4",
              fileName: `instagram_${index + 1}.mp4`,
              caption: fileCaption,
              contextInfo
            },
            { quoted: msg, mediaUploadTimeoutMs: 120_000 }
          );
        } else {
          await sock.sendMessage(
            chat,
            {
              image: buffer,
              mimetype: "image/jpeg",
              caption: fileCaption,
              contextInfo
            },
            { quoted: msg, mediaUploadTimeoutMs: 120_000 }
          );
        }
      }
    } catch (err: any) {
      const reason =
        err?.name === "TimeoutError" || err?.name === "AbortError"
          ? "Instagram tardó demasiado en responder."
          : err?.message || "desconocido";

      melody
        .reply(`ᗜᗜ ׂ₎📸ິㅤ࣭ㅤׄㅤ Error al descargar Instagram: ${reason}`)
        .catch(() => {});
    }
  }
};
