import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "#db";

export interface GachaCharacter {
  id?: string;
  characterId?: string;
  name: string;
  gender: string;
  series: string;
  value: number;
  imageTag?: string;
}

const catalogPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "data/gacha-characters.json");
export const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as GachaCharacter[];
const byName = new Map(catalog.map((character) => [character.name.toLocaleLowerCase(), character]));
let catalogSeeded = false;

export function ensureGachaCatalog(): void {
  if (catalogSeeded) return;
  db.seedGachaCatalog(catalog);
  catalogSeeded = true;
}


export function findCharacter(query: string): GachaCharacter | undefined {
  const clean = query.trim().toLocaleLowerCase();
  if (!clean) return undefined;
  return byName.get(clean) || db.findGachaCharacter(clean) || catalog.find((character) => character.name.toLocaleLowerCase().includes(clean));
}

export function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const left = seconds % 60;
  return minutes ? `${minutes} min ${left} s` : `${left} s`;
}

export function displayName(userId: string, pushName?: string): string {
  return pushName || db.getUser(userId).pushName || userId.split("@")[0];
}

export function quotedMessageId(msg: any): string | undefined {
  const content = msg?.message;
  const candidates = [
    content?.extendedTextMessage?.contextInfo,
    content?.imageMessage?.contextInfo,
    content?.videoMessage?.contextInfo,
    content?.documentMessage?.contextInfo,
    content?.stickerMessage?.contextInfo,
    content?.buttonsResponseMessage?.contextInfo,
    content?.listResponseMessage?.contextInfo,
    content?.templateButtonReplyMessage?.contextInfo
  ];
  return candidates.map((item) => item?.stanzaId).find((id) => typeof id === "string");
}

const imageCache = new Map<string, string>();
const pendingImages = new Map<string, Promise<Buffer | null>>();
const CACHE_LIMIT = 250;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const SAFE_HOSTS = new Set(["safebooru.org", "danbooru.donmai.us", "cdn.donmai.us", "i.pinimg.com"]);

function safeImageUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !SAFE_HOSTS.has(url.hostname)) return undefined;
    if (!/\.(jpe?g|png|webp)$/i.test(url.pathname)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

async function lookupSafeImage(tag: string): Promise<string | undefined> {
  const normalized = tag.trim().replace(/\s+/g, "_");
  if (!normalized) return undefined;
  const cached = imageCache.get(normalized);
  if (cached) return cached;
  const urls = [
    `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=100&tags=${encodeURIComponent(`${normalized} rating:safe`)}`,
    `https://danbooru.donmai.us/posts.json?limit=100&tags=${encodeURIComponent(`${normalized} rating:g`)}`,
    `https://fare.ink/search/pin?q=${encodeURIComponent(`${tag} anime character SFW non-nude`)}&limit=20`
  ];
  for (const endpoint of urls) {
    try {
      const pinterest = endpoint.includes("fare.ink");
      const response = await fetch(endpoint, {
        headers: { accept: "application/json", "user-agent": "Arlette-Bot/2.0" },
        signal: AbortSignal.timeout(pinterest ? 5000 : 4500)
      });
      if (!response.ok || !(response.headers.get("content-type") || "").includes("json")) continue;
      const body = await response.json() as any;
      const safe = pinterest
        ? (Array.isArray(body?.results) ? body.results : []).filter((row: any) => {
            const text = `${row?.title || ""} ${row?.description || ""}`.toLowerCase();
            const unsafe = /\b(nude|nsfw|porn|hentai|explicit|18\+|lewd|naked)\b/i.test(text);
            return !unsafe && String(row?.type || "").toLowerCase() !== "video";
          }).map((row: any) => safeImageUrl(row?.image || row?.descarga)).filter(Boolean) as string[]
        : (Array.isArray(body) ? body : Array.isArray(body?.post) ? body.post : []).filter((row: any) => {
            const rating = String(row?.rating || "").toLowerCase();
            return rating === "s" || rating === "g";
          }).map((row: any) => safeImageUrl(row?.file_url || row?.large_file_url || row?.media_asset?.variants?.find((item: any) => item?.type === "720x720")?.url)).filter(Boolean) as string[];
      if (!safe.length) continue;
      const selected = safe[Math.floor(Math.random() * safe.length)];
      if (imageCache.size >= CACHE_LIMIT) imageCache.delete(imageCache.keys().next().value || "");
      imageCache.set(normalized, selected);
      return selected;
    } catch {}
  }
  return undefined;
}

async function downloadSafeImage(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, {
      headers: { accept: "image/jpeg,image/png,image/webp", "user-agent": "Arlette-Bot/2.0" },
      signal: AbortSignal.timeout(7000)
    });
    if (!response.ok) return null;
    const mime = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(mime)) return null;
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > MAX_IMAGE_BYTES || !response.body) return null;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  } catch {
    return null;
  }
}

export async function getSafeCharacterImage(character: GachaCharacter & { imageTag?: string }): Promise<Buffer | null> {
  const tag = character.imageTag?.trim();
  if (!tag) return null;
  const existing = pendingImages.get(tag);
  if (existing) return existing;
  const pending = (async () => {
    const url = await lookupSafeImage(tag);
    return url ? downloadSafeImage(url) : null;
  })().finally(() => pendingImages.delete(tag));
  pendingImages.set(tag, pending);
  return pending;
}
