import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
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
  packKey: string;
  name: string;
  stickers: SavedStickerEntry[];
  updatedAt: number;
}

const packCache: Map<string, Map<string, UserStickerPack>> =
  ((globalThis as any).__arletteUserStickerPacks ??= new Map());

let tableReady = false;

function ensurePackTable(): void {
  if (tableReady) return;
  const eng = (db as any).__engine;
  if (eng && typeof eng.exec === "function") {
    eng.exec(`
      CREATE TABLE IF NOT EXISTS user_sticker_packs (
        userId TEXT NOT NULL,
        packKey TEXT NOT NULL,
        name TEXT NOT NULL,
        stickersJson TEXT NOT NULL DEFAULT '[]',
        updatedAt INTEGER NOT NULL,
        PRIMARY KEY (userId, packKey)
      );
    `);
  }
  tableReady = true;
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
          "SELECT packKey, name, stickersJson, updatedAt FROM user_sticker_packs WHERE userId = ? ORDER BY updatedAt DESC"
        )
        .all(userId) as Array<{
        packKey: string;
        name: string;
        stickersJson: string;
        updatedAt: number;
      }>;

      for (const r of rows) {
        let stickers: SavedStickerEntry[] = [];
        try {
          const parsed = JSON.parse(r.stickersJson || "[]");
          if (Array.isArray(parsed)) stickers = parsed;
        } catch {}
        map.set(r.packKey, {
          packKey: r.packKey,
          name: r.name,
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

export function listUserPacks(userId: string): UserStickerPack[] {
  return Array.from(getUserPacksMap(userId).values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveUserPack(userId: string, pack: UserStickerPack): void {
  ensurePackTable();
  pack.updatedAt = Date.now();
  const map = getUserPacksMap(userId);
  map.set(pack.packKey, pack);

  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare(`
          INSERT INTO user_sticker_packs (userId, packKey, name, stickersJson, updatedAt)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(userId, packKey) DO UPDATE SET
            name = excluded.name,
            stickersJson = excluded.stickersJson,
            updatedAt = excluded.updatedAt
        `)
        .run(userId, pack.packKey, pack.name, JSON.stringify(pack.stickers), pack.updatedAt);
    } catch {}
  }
}

export function deleteUserPack(userId: string, packNameOrKey: string): UserStickerPack | null {
  ensurePackTable();
  const key = normalizePackKey(packNameOrKey);
  const map = getUserPacksMap(userId);
  const existing = map.get(key);
  if (!existing) return null;

  map.delete(key);
  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare("DELETE FROM user_sticker_packs WHERE userId = ? AND packKey = ?")
        .run(userId, key);
    } catch {}
  }
  return existing;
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
  const soundMedia = stickerMsg.soundMessage || stickerMsg.audioMessage;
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
