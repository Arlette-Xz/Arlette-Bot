import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import webp from "node-webpmux";
import { downloadContentFromMessage } from "baileys";
import { db } from "#db";

const STICKER_SIZE = 512;
const VIDEO_MAX_SECONDS = 20;
const MAX_SOUND_BYTES = 1024 * 1024;
const MAX_SOUND_SECONDS = 30;

export interface StickerExifMetadata {
  packname?: string;
  author?: string;
  categories?: string[];
}

export interface StickerMediaInput {
  mimetype: string;
  data: Buffer;
}

export interface SavedStickerEntry {
  dataBase64: string;
  emojis: string[];
  soundBase64?: string;
}

export interface UserStickerPack {
  code: string;
  packKey: string;
  name: string;
  description: string;
  isPrivate: boolean;
  favorite: boolean;
  stickers: SavedStickerEntry[];
  updatedAt: number;
}

const packCache: Map<string, Map<string, UserStickerPack>> =
  ((globalThis as any).__arletteUserStickerPacks ??= new Map());

const audioCache: Map<string, { base64: string; updatedAt: number }> =
  ((globalThis as any).__arletteUserStickerAudio ??= new Map());

let tableReady = false;

function ensurePackTable(): void {
  if (tableReady) return;
  const eng = (db as any).__engine;
  if (eng && typeof eng.exec === "function") {
    eng.exec(`
      CREATE TABLE IF NOT EXISTS user_sticker_packs (
        userId TEXT NOT NULL,
        packKey TEXT NOT NULL,
        code TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        isPrivate INTEGER NOT NULL DEFAULT 0,
        favorite INTEGER NOT NULL DEFAULT 0,
        stickersJson TEXT NOT NULL DEFAULT '[]',
        updatedAt INTEGER NOT NULL,
        PRIMARY KEY (userId, packKey)
      );

      CREATE TABLE IF NOT EXISTS user_sticker_audio (
        userId TEXT PRIMARY KEY,
        audioBase64 TEXT NOT NULL,
        updatedAt INTEGER NOT NULL
      );
    `);

    try {
      const cols = eng
        .prepare("PRAGMA table_info(user_sticker_packs)")
        .all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === "code")) {
        eng.exec("ALTER TABLE user_sticker_packs ADD COLUMN code TEXT NOT NULL DEFAULT ''");
      }
      if (!cols.some((c) => c.name === "description")) {
        eng.exec("ALTER TABLE user_sticker_packs ADD COLUMN description TEXT NOT NULL DEFAULT ''");
      }
      if (!cols.some((c) => c.name === "isPrivate")) {
        eng.exec("ALTER TABLE user_sticker_packs ADD COLUMN isPrivate INTEGER NOT NULL DEFAULT 0");
      }
      if (!cols.some((c) => c.name === "favorite")) {
        eng.exec("ALTER TABLE user_sticker_packs ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0");
      }
    } catch {}
  }
  tableReady = true;
}

export function generatePackCode(): string {
  return randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
}

export function normalizePackKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function loadUserPacksFromDb(userId: string): Map<string, UserStickerPack> {
  ensurePackTable();
  const map = new Map<string, UserStickerPack>();
  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      const rows = eng
        .prepare(
          "SELECT packKey, code, name, description, isPrivate, favorite, stickersJson, updatedAt FROM user_sticker_packs WHERE userId = ? ORDER BY updatedAt DESC"
        )
        .all(userId) as Array<{
        packKey: string;
        code?: string;
        name: string;
        description?: string;
        isPrivate?: number;
        favorite?: number;
        stickersJson: string;
        updatedAt: number;
      }>;

      for (const r of rows) {
        let stickers: SavedStickerEntry[] = [];
        try {
          const parsed = JSON.parse(r.stickersJson || "[]");
          if (Array.isArray(parsed)) stickers = parsed;
        } catch {}
        const code = r.code && r.code.trim() ? r.code.trim() : generatePackCode();
        map.set(r.packKey, {
          code,
          packKey: r.packKey,
          name: r.name,
          description: r.description || "",
          isPrivate: Boolean(r.isPrivate),
          favorite: Boolean(r.favorite),
          stickers,
          updatedAt: r.updatedAt || Date.now()
        });
      }
    } catch {}
  }
  return map;
}

export function getUserPacksMap(userId: string): Map<string, UserStickerPack> {
  let map = packCache.get(userId);
  if (!map) {
    map = loadUserPacksFromDb(userId);
    packCache.set(userId, map);
  }
  return map;
}

export function findPackByNameOrCode(userId: string, query: string): UserStickerPack | undefined {
  const clean = query.trim();
  if (!clean) return undefined;
  const map = getUserPacksMap(userId);
  const byKey = map.get(normalizePackKey(clean));
  if (byKey) return byKey;

  const upper = clean.toUpperCase();
  for (const p of map.values()) {
    if (p.code.toUpperCase() === upper) return p;
  }
  return undefined;
}

export function listUserPacks(userId: string): UserStickerPack[] {
  return Array.from(getUserPacksMap(userId).values()).sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function saveUserPack(userId: string, pack: UserStickerPack): void {
  ensurePackTable();
  if (!pack.code) pack.code = generatePackCode();
  pack.updatedAt = Date.now();
  const map = getUserPacksMap(userId);
  map.set(pack.packKey, pack);

  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare(`
          INSERT INTO user_sticker_packs (userId, packKey, code, name, description, isPrivate, favorite, stickersJson, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(userId, packKey) DO UPDATE SET
            code = excluded.code,
            name = excluded.name,
            description = excluded.description,
            isPrivate = excluded.isPrivate,
            favorite = excluded.favorite,
            stickersJson = excluded.stickersJson,
            updatedAt = excluded.updatedAt
        `)
        .run(
          userId,
          pack.packKey,
          pack.code,
          pack.name,
          pack.description || "",
          pack.isPrivate ? 1 : 0,
          pack.favorite ? 1 : 0,
          JSON.stringify(pack.stickers),
          pack.updatedAt
        );
    } catch {}
  }
}

export function deleteUserPack(userId: string, packNameOrKey: string): UserStickerPack | null {
  ensurePackTable();
  const found = findPackByNameOrCode(userId, packNameOrKey);
  if (!found) return null;

  const map = getUserPacksMap(userId);
  map.delete(found.packKey);

  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare("DELETE FROM user_sticker_packs WHERE userId = ? AND packKey = ?")
        .run(userId, found.packKey);
    } catch {}
  }
  return found;
}

export function saveUserAudio(userId: string, base64: string): void {
  ensurePackTable();
  const now = Date.now();
  audioCache.set(userId, { base64, updatedAt: now });

  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare(`
          INSERT INTO user_sticker_audio (userId, audioBase64, updatedAt)
          VALUES (?, ?, ?)
          ON CONFLICT(userId) DO UPDATE SET
            audioBase64 = excluded.audioBase64,
            updatedAt = excluded.updatedAt
        `)
        .run(userId, base64, now);
    } catch {}
  }
}

export function getUserAudio(userId: string): Buffer | null {
  ensurePackTable();
  const cached = audioCache.get(userId);
  if (cached?.base64) return Buffer.from(cached.base64, "base64");

  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      const row = eng
        .prepare("SELECT audioBase64, updatedAt FROM user_sticker_audio WHERE userId = ?")
        .get(userId) as { audioBase64?: string; updatedAt?: number } | undefined;
      if (row?.audioBase64) {
        audioCache.set(userId, { base64: row.audioBase64, updatedAt: row.updatedAt || Date.now() });
        return Buffer.from(row.audioBase64, "base64");
      }
    } catch {}
  }
  return null;
}

export function deleteUserAudio(userId: string): boolean {
  ensurePackTable();
  const hadCache = audioCache.delete(userId);
  let hadDb = false;

  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      const info = eng.prepare("DELETE FROM user_sticker_audio WHERE userId = ?").run(userId);
      hadDb = Boolean(info?.changes);
    } catch {}
  }
  return hadCache || hadDb;
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
      stdio: ["ignore", "ignore", "pipe"]
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `ffmpeg falló con código ${code}`));
    });
  });
}

function tempFile(ext: string): string {
  return path.join(tmpdir(), `${randomBytes(6).toString("hex")}.${ext}`);
}

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function imageToWebp(media: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("img");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, media);

  try {
    await runFfmpeg([
      "-i", tmpIn,
      "-vcodec", "libwebp",
      "-vf", `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
      "-lossless", "0",
      "-q:v", "75",
      "-compression_level", "4",
      "-preset", "picture",
      "-an",
      tmpOut
    ]);
    return await fs.readFile(tmpOut);
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
    await fs.rm(tmpOut, { force: true }).catch(() => {});
  }
}

export async function videoToWebp(media: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("mp4");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, media);

  try {
    await runFfmpeg([
      "-i", tmpIn,
      "-vcodec", "libwebp",
      "-vf", `fps=10,scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
      "-loop", "0",
      "-ss", "00:00:00",
      "-t", String(VIDEO_MAX_SECONDS),
      "-preset", "picture",
      "-an",
      "-vsync", "0",
      "-lossless", "0",
      "-compression_level", "4",
      "-q:v", "50",
      tmpOut
    ]);
    return await fs.readFile(tmpOut);
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
    await fs.rm(tmpOut, { force: true }).catch(() => {});
  }
}

export async function webpToPngCover(webpBuffer: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("webp");
  const tmpOut = tempFile("png");
  await fs.writeFile(tmpIn, webpBuffer);

  try {
    await runFfmpeg([
      "-i", tmpIn,
      "-vf", `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=#00000000`,
      "-frames:v", "1",
      "-update", "1",
      tmpOut
    ]);
    return await fs.readFile(tmpOut);
  } catch {
    await runFfmpeg([
      "-f", "lavfi",
      "-i", `color=c=0x00000000:s=${STICKER_SIZE}x${STICKER_SIZE}:d=1,format=rgba`,
      "-frames:v", "1",
      "-update", "1",
      tmpOut
    ]);
    return await fs.readFile(tmpOut);
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
    await fs.rm(tmpOut, { force: true }).catch(() => {});
  }
}

export function isAnimatedWebp(buf: Buffer): boolean {
  if (!Buffer.isBuffer(buf) || buf.length < 22) return false;
  if (buf.toString("ascii", 12, 16) === "VP8X" && (buf[20] & 0x02) !== 0) return true;
  return buf.includes(Buffer.from("ANIM"));
}

export async function writeExif(
  media: StickerMediaInput,
  metadata: StickerExifMetadata = {}
): Promise<string> {
  const wMedia = /webp/.test(media.mimetype)
    ? media.data
    : /image/.test(media.mimetype)
      ? await imageToWebp(media.data)
      : /video/.test(media.mimetype)
        ? await videoToWebp(media.data)
        : Buffer.alloc(0);

  if (!wMedia.length) throw new Error("Media sticker vacío.");

  const tmpIn = tempFile("webp");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, wMedia);

  const img = new webp.Image();
  const packname = typeof metadata.packname === "string" ? metadata.packname : "Arlette-Bot";
  const author = typeof metadata.author === "string" ? metadata.author : "Melody";
  const packId = randomBytes(12).toString("hex");

  const json = {
    "sticker-pack-id": packId,
    "sticker-pack-name": packname,
    "sticker-pack-publisher": author,
    "android-app-store-link": "",
    "ios-app-store-link": "",
    emojis: Array.isArray(metadata.categories) && metadata.categories.length
      ? metadata.categories
      : ["🎀"]
  };

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);
  const jsonBuff = Buffer.from(JSON.stringify(json), "utf-8");
  const exif = Buffer.concat([exifAttr, jsonBuff]);
  exif.writeUIntLE(jsonBuff.length, 14, 4);

  try {
    await img.load(tmpIn);
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
  }

  img.exif = exif;
  await img.save(tmpOut);

  return tmpOut;
}

export async function audioToOggOpus(audioBuffer: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("aud");
  const tmpOut = tempFile("ogg");
  await fs.writeFile(tmpIn, audioBuffer);

  try {
    await runFfmpeg([
      "-i", tmpIn,
      "-vn",
      "-c:a", "libopus",
      "-ac", "1",
      "-b:a", "48k",
      "-t", String(MAX_SOUND_SECONDS),
      "-avoid_negative_ts", "make_zero",
      tmpOut
    ]);
    const ogg = await fs.readFile(tmpOut);
    if (ogg.byteLength > MAX_SOUND_BYTES) {
      throw new Error("El audio supera el límite de 1 MB para stickers con sonido.");
    }
    return ogg;
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
    await fs.rm(tmpOut, { force: true }).catch(() => {});
  }
}

export async function extractStickerSound(stickerMsg: any): Promise<Buffer | null> {
  if (!stickerMsg) return null;
  const soundMedia =
    stickerMsg.soundMessage ||
    stickerMsg.audioMessage ||
    stickerMsg.contextInfo?.quotedMessage?.audioMessage ||
    stickerMsg.contextInfo?.quotedMessage?.soundMessage;
  if (!soundMedia) return null;

  try {
    const stream = await downloadContentFromMessage(soundMedia, "audio");
    const raw = await streamToBuffer(stream);
    if (!raw.length) return null;
    return await audioToOggOpus(raw);
  } catch {
    return null;
  }
}

export async function extractVideoAudio(videoMsg: any): Promise<Buffer | null> {
  if (!videoMsg) return null;

  try {
    const stream = await downloadContentFromMessage(videoMsg, "video");
    const raw = await streamToBuffer(stream);
    if (!raw.length) return null;
    return await audioToOggOpus(raw);
  } catch {
    return null;
  }
}

export async function resolveStickerSound(options: {
  stickerMsg?: any;
  audioMsg?: any;
  videoMsg?: any;
  includeSavedAudio?: boolean;
  userId?: string;
}): Promise<Buffer | null> {
  if (options.audioMsg) {
    try {
      const stream = await downloadContentFromMessage(options.audioMsg, "audio");
      const raw = await streamToBuffer(stream);
      if (raw.length) return await audioToOggOpus(raw);
    } catch {}
  }

  if (options.stickerMsg) {
    const stkAudio = await extractStickerSound(options.stickerMsg);
    if (stkAudio?.length) return stkAudio;
  }

  if (options.videoMsg) {
    const vidAudio = await extractVideoAudio(options.videoMsg);
    if (vidAudio?.length) return vidAudio;
  }

  if (options.includeSavedAudio && options.userId) {
    return getUserAudio(options.userId);
  }

  return null;
}

export async function stripStickerSound(stickerBuffer: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("webp");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, stickerBuffer);

  try {
    await runFfmpeg([
      "-i", tmpIn,
      "-vcodec", "libwebp",
      "-loop", "0",
      "-an",
      "-lossless", "0",
      "-q:v", "75",
      tmpOut
    ]);
    return await fs.readFile(tmpOut);
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
    await fs.rm(tmpOut, { force: true }).catch(() => {});
  }
}

export async function sendWebpStickerWithSound(
  sock: any,
  chat: string,
  stickerBuffer: Buffer,
  audioBuffer: Buffer,
  quoted?: any
): Promise<void> {
  const oggAudio = await audioToOggOpus(audioBuffer);
  await sock.sendMessage(
    chat,
    {
      sticker: stickerBuffer,
      sound: oggAudio
    },
    quoted ? { quoted } : undefined
  );
}
