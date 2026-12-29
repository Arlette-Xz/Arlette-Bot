import type { GachaCharacter } from "#gacha";

const imageCache = new Map<string, string>();
const pendingImages = new Map<string, Promise<Buffer | null>>();
const CACHE_LIMIT = 250;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const SAFE_HOSTS = new Set(["safebooru.org", "danbooru.donmai.us"]);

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
  const normalized = tag.trim().replace(/\s+/g, "_").replace(/[^\w-]/g, "");
  if (!normalized) return undefined;
  const cached = imageCache.get(normalized);
  if (cached) return cached;
  const urls = [
    `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=100&tags=${encodeURIComponent(`${normalized} rating:safe`)}`,
    `https://danbooru.donmai.us/posts.json?limit=100&tags=${encodeURIComponent(`${normalized} rating:g`)}`
  ];
  for (const endpoint of urls) {
    try {
      const response = await fetch(endpoint, {
        headers: { accept: "application/json", "user-agent": "Arlette-Bot/2.0 (safe character image search)" },
        signal: AbortSignal.timeout(4500)
      });
      if (!response.ok || !(response.headers.get("content-type") || "").includes("json")) continue;
      const body = await response.json() as any;
      const rows = Array.isArray(body) ? body : Array.isArray(body?.post) ? body.post : [];
      const safe = rows.filter((row: any) => {
        const rating = String(row?.rating || "").toLowerCase();
        return rating === "s" || rating === "g";
      }).map((row: any) => safeImageUrl(row?.file_url || row?.large_file_url)).filter(Boolean) as string[];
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
