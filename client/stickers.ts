import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import webp from "node-webpmux";
import {
  proto,
  downloadContentFromMessage,
  generateWAMessageFromContent,
  prepareWAMessageMedia
} from "baileys";
import { db } from "#db";

const STICKER_SIZE = 512;
const TRAY_ICON_SIZE = 96;
const VIDEO_MAX_SECONDS = 10;
const MAX_STATIC_BYTES = 100 * 1024;
const MAX_ANIMATED_BYTES = 500 * 1024;
const EXIF_BUDGET_BYTES = 2 * 1024;
const MAX_SOUND_BYTES = 1024 * 1024;
const MAX_SOUND_SECONDS = 30;
const FFMPEG_TIMEOUT_MS = 30_000;
const MAX_STDERR_BYTES = 8 * 1024;
const MAX_CACHE_USERS = 300;
const MAX_AUDIO_CACHE = 300;
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;

const AUDIO_SYMBOL = Symbol.for("arlette.rawSoundStickerAudioMessage");
const PATCH_SYMBOL = Symbol.for("soundSticker.decodePatch.v1");
const SOUND_STICKER_TAG = Buffer.from([0xb2, 0x08]);
const STICKER_AUDIO_FIELD = 26;
const STICKER_AUDIO_TAG = (STICKER_AUDIO_FIELD << 3) | 2;
const ENCODER_PATCH_SYMBOL = Symbol.for("arlette.soundSticker.encoderPatch.v1");
const ENCODER_STATE_SYMBOL = Symbol.for("arlette.soundSticker.encoderState.v1");

const stickerProto: any = (proto as any)?.Message?.StickerMessage;
if (!stickerProto) throw new Error("Baileys no expone proto.Message.StickerMessage.");
if (!stickerProto[ENCODER_STATE_SYMBOL]) {
  Object.defineProperty(stickerProto, ENCODER_STATE_SYMBOL, {
    value: { pendingAudio: new Map<string, { bytes: Buffer; createdAt: number }>() },
    configurable: false
  });
}
const pendingStickerAudio: Map<string, { bytes: Buffer; createdAt: number }> =
  stickerProto[ENCODER_STATE_SYMBOL].pendingAudio;
const PENDING_AUDIO_TTL_MS = 60 * 60 * 1000;
const MAX_PENDING_AUDIO = 200;

export interface StickerExifMetadata {
  packId?: string;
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

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.size >= maxSize && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

function readVarint(buf: Buffer, pos: number): { value: number; pos: number } | null {
  let value = 0;
  let multiplier = 1;
  for (let i = 0; i < 10; i++) {
    if (pos >= buf.length) return null;
    const byte = buf[pos++];
    value += (byte & 0x7f) * multiplier;
    if (!(byte & 0x80)) return { value, pos };
    multiplier *= 128;
  }
  return null;
}

function readField(buf: Buffer, wanted: number): Buffer | null {
  let pos = 0;
  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    if (!tag || !tag.value) return null;
    pos = tag.pos;
    const field = Math.floor(tag.value / 8);
    const wire = tag.value & 7;
    if (wire === 2) {
      const size = readVarint(buf, pos);
      if (!size || size.value > buf.length - size.pos) return null;
      const start = size.pos;
      const end = start + size.value;
      if (field === wanted) return buf.subarray(start, end);
      pos = end;
    } else if (wire === 0) {
      const value = readVarint(buf, pos);
      if (!value) return null;
      pos = value.pos;
    } else if (wire === 1) {
      pos += 8;
    } else if (wire === 5) {
      pos += 4;
    } else {
      return null;
    }
    if (pos > buf.length) return null;
  }
  return null;
}

function listFields(buf: Buffer): Array<{ field: number; bytes: Buffer }> {
  const fields: Array<{ field: number; bytes: Buffer }> = [];
  let pos = 0;
  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    if (!tag || !tag.value) return [];
    pos = tag.pos;
    const wire = tag.value & 7;
    if (wire === 2) {
      const size = readVarint(buf, pos);
      if (!size || size.value > buf.length - size.pos) return [];
      const start = size.pos;
      const end = start + size.value;
      fields.push({ field: Math.floor(tag.value / 8), bytes: buf.subarray(start, end) });
      pos = end;
    } else if (wire === 0) {
      const value = readVarint(buf, pos);
      if (!value) return [];
      pos = value.pos;
    } else if (wire === 1) {
      pos += 8;
    } else if (wire === 5) {
      pos += 4;
    } else {
      return [];
    }
    if (pos > buf.length) return [];
  }
  return fields;
}

function findWrapper(raw: Buffer): { inner: Buffer; audio: Buffer } | null {
  const stack: Array<{ bytes: Buffer; depth: number }> = [{ bytes: raw, depth: 0 }];
  let visited = 0;
  while (stack.length && visited++ < 5000) {
    const current = stack.pop()!;
    const { bytes, depth } = current;
    if (depth > 12 || bytes.length < 8 || bytes.length > 2 * 1024 * 1024) continue;
    const fields = listFields(bytes);
    for (const entry of fields) {
      if (entry.field === 134) {
        const inner = readField(entry.bytes, 1);
        const sticker = inner && readField(inner, 26);
        const audio = sticker && readField(sticker, 26);
        if (inner?.length && audio?.length) return { inner, audio };
      }
      if (depth < 12 && entry.bytes.length >= 8 && entry.bytes.length <= 2 * 1024 * 1024) {
        stack.push({ bytes: entry.bytes, depth: depth + 1 });
      }
    }
  }
  return null;
}

function getRawBytes(input: any, length?: number): Buffer | null {
  if (Buffer.isBuffer(input) || input instanceof Uint8Array) {
    const bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
    return typeof length === "number" && Number.isInteger(length) && length >= 0
      ? bytes.subarray(0, length)
      : bytes;
  }
  if (input?.buf instanceof Uint8Array && Number.isInteger(input.pos)) {
    const end = typeof length === "number" && Number.isInteger(length) ? input.pos + length : input.len;
    if (end >= input.pos && end <= input.buf.length) {
      return Buffer.from(input.buf.subarray(input.pos, end));
    }
  }
  return null;
}

function findQuotedTarget(root: any): any {
  const seen = new Set<any>();
  const stack: any[] = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object" || seen.has(node) || Buffer.isBuffer(node) || ArrayBuffer.isView(node)) {
      continue;
    }
    seen.add(node);
    if (node.contextInfo?.quotedMessage) return node.contextInfo.quotedMessage;
    for (const child of Object.values(node)) {
      if (child && typeof child === "object") stack.push(child);
    }
  }
  return null;
}

export function installSoundStickerScraper(): void {
  const Message: any = proto?.Message;
  if (typeof Message?.decode !== "function") return;
  if (Message.decode[PATCH_SYMBOL]) return;

  const originalDecode = Message.decode;
  function patchedDecode(this: any, input: any, length?: number) {
    const raw = getRawBytes(input, length);
    const decoded = originalDecode.apply(this, arguments as any);
    if (!raw || !raw.includes(SOUND_STICKER_TAG) || !decoded || typeof decoded !== "object") {
      return decoded;
    }

    try {
      const direct134 = readField(raw, 134);
      const wrapper = direct134
        ? { inner: readField(direct134, 1), audio: null as Buffer | null }
        : findWrapper(raw);

      if (wrapper?.inner) {
        const inner = wrapper.inner;
        const stickerBytes = readField(inner, 26);
        const audioBytes = wrapper.audio || (stickerBytes && readField(stickerBytes, 26));
        if (audioBytes?.length) {
          const decodedMessage = originalDecode.call(this, inner);
          const audioMessage = (proto as any).Message.AudioMessage.decode(audioBytes);
          const sticker = decodedMessage?.stickerMessage;
          if (sticker) {
            Object.defineProperty(sticker, AUDIO_SYMBOL, {
              value: audioMessage,
              configurable: true
            });
          }
          const target = direct134 ? decoded : findQuotedTarget(decoded);
          if (target && decodedMessage) {
            Object.assign(target, decodedMessage);
          }
        }
      }
    } catch (error: any) {
      console.warn("[sound-sticker] no se pudo leer el audio incrustado:", error?.message || error);
    }
    return decoded;
  }

  Object.defineProperty(patchedDecode, PATCH_SYMBOL, { value: true });
  Message.decode = patchedDecode;
}

export function findSoundStickerAudio(root: any): any {
  if (!root) return null;
  const seen = new Set<any>();
  const stack: any[] = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object" || seen.has(node) || Buffer.isBuffer(node) || ArrayBuffer.isView(node)) {
      continue;
    }
    seen.add(node);
    if ((node as any)[AUDIO_SYMBOL]) return (node as any)[AUDIO_SYMBOL];
    for (const child of Object.values(node)) {
      if (child && typeof child === "object") stack.push(child);
    }
  }
  return null;
}

async function streamToBuffer(stream: AsyncIterable<Uint8Array>, maxBytes = MAX_MEDIA_BYTES): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf = Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("El archivo multimedia supera el límite máximo permitido.");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export async function downloadSoundStickerAudio(root: any): Promise<Buffer | null> {
  const audioMessage = findSoundStickerAudio(root);
  if (!audioMessage) return null;
  const stream = await downloadContentFromMessage(audioMessage, "audio");
  return streamToBuffer(stream, MAX_SOUND_BYTES * 2);
}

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
    setBoundedMap(packCache, userId, map, MAX_CACHE_USERS);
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
  setBoundedMap(audioCache, userId, { base64, updatedAt: now }, MAX_AUDIO_CACHE);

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
        setBoundedMap(
          audioCache,
          userId,
          { base64: row.audioBase64, updatedAt: row.updatedAt || Date.now() },
          MAX_AUDIO_CACHE
        );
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
    const child = spawn(
      process.env.FFMPEG_PATH || "ffmpeg",
      ["-hide_banner", "-loglevel", "error", "-y", ...args],
      { stdio: ["ignore", "ignore", "pipe"] }
    );
    let settled = false;
    let stderr = "";
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error("ffmpeg excedió el tiempo límite."));
    }, FFMPEG_TIMEOUT_MS);
    timer.unref?.();

    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_STDERR_BYTES) {
        stderr += chunk.toString();
      }
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `ffmpeg falló con código ${code}`));
    });
  });
}

function tempFile(ext: string): string {
  return path.join(tmpdir(), `${randomBytes(6).toString("hex")}.${ext}`);
}

function getWebpSize(buf: Buffer): { width: number; height: number } | null {
  if (!Buffer.isBuffer(buf) || buf.length < 25) return null;
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8X" && buf.length >= 30) {
    return {
      width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
      height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))
    };
  }
  if (chunk === "VP8L" && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1
    };
  }
  if (chunk === "VP8 " && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff
    };
  }
  return null;
}

export async function imageToWebp(media: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("img");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, media);

  const qualities = [72, 55, 40, 28, 18];
  const limit = MAX_STATIC_BYTES - EXIF_BUDGET_BYTES;

  try {
    for (let i = 0; i < qualities.length; i++) {
      await runFfmpeg([
        "-i", tmpIn,
        "-vcodec", "libwebp",
        "-vf", `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
        "-lossless", "0",
        "-q:v", String(qualities[i]),
        "-compression_level", "6",
        "-preset", "picture",
        "-an",
        tmpOut
      ]);
      const out = await fs.readFile(tmpOut);
      if (out.byteLength <= limit || i === qualities.length - 1) {
        return out;
      }
    }
    throw new Error("No se pudo convertir la imagen a WebP.");
  } finally {
    await fs.rm(tmpIn, { force: true }).catch(() => {});
    await fs.rm(tmpOut, { force: true }).catch(() => {});
  }
}

export async function videoToWebp(media: Buffer): Promise<Buffer> {
  const tmpIn = tempFile("mp4");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, media);

  const presets = [
    { fps: 10, q: 42 },
    { fps: 10, q: 30 },
    { fps: 8, q: 22 },
    { fps: 8, q: 14 }
  ];
  const limit = MAX_ANIMATED_BYTES - EXIF_BUDGET_BYTES;

  try {
    for (let i = 0; i < presets.length; i++) {
      const { fps, q } = presets[i];
      await runFfmpeg([
        "-i", tmpIn,
        "-vcodec", "libwebp",
        "-vf", `fps=${fps},scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
        "-loop", "0",
        "-ss", "00:00:00",
        "-t", String(VIDEO_MAX_SECONDS),
        "-preset", "default",
        "-an",
        "-fps_mode", "cfr",
        "-lossless", "0",
        "-compression_level", "6",
        "-q:v", String(q),
        tmpOut
      ]);
      const out = await fs.readFile(tmpOut);
      if (out.byteLength <= limit || i === presets.length - 1) {
        return out;
      }
    }
    throw new Error("No se pudo convertir el video a WebP.");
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
      "-vf", `scale=${TRAY_ICON_SIZE}:${TRAY_ICON_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${TRAY_ICON_SIZE}:${TRAY_ICON_SIZE}:(ow-iw)/2:(oh-ih)/2:color=#00000000`,
      "-frames:v", "1",
      "-update", "1",
      "-compression_level", "9",
      tmpOut
    ]);
    return await fs.readFile(tmpOut);
  } catch {
    await runFfmpeg([
      "-f", "lavfi",
      "-i", `color=c=0x00000000:s=${TRAY_ICON_SIZE}x${TRAY_ICON_SIZE}:d=1,format=rgba`,
      "-frames:v", "1",
      "-update", "1",
      "-compression_level", "9",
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
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return false;
  if (buf.toString("ascii", 12, 16) === "VP8X" && (buf[20] & 0x02) !== 0) return true;
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const tag = buf.toString("ascii", offset, offset + 4);
    if (tag === "ANIM" || tag === "ANMF") return true;
    const size = buf.readUInt32LE(offset + 4);
    const next = offset + 8 + size + (size & 1);
    if (next <= offset) break;
    offset = next;
  }
  return false;
}

export async function writeExif(
  media: StickerMediaInput,
  metadata: StickerExifMetadata = {}
): Promise<string> {
  let wMedia: Buffer;
  if (/webp/.test(media.mimetype)) {
    const animated = isAnimatedWebp(media.data);
    const size = getWebpSize(media.data);
    const maxBytes = (animated ? MAX_ANIMATED_BYTES : MAX_STATIC_BYTES) - EXIF_BUDGET_BYTES;
    const validDims = size?.width === STICKER_SIZE && size?.height === STICKER_SIZE;
    if (validDims && media.data.byteLength <= maxBytes) {
      wMedia = media.data;
    } else if (animated) {
      try {
        wMedia = await videoToWebp(media.data);
      } catch {
        wMedia = media.data;
      }
    } else {
      wMedia = await imageToWebp(media.data);
    }
  } else if (/image/.test(media.mimetype)) {
    wMedia = await imageToWebp(media.data);
  } else if (/video/.test(media.mimetype)) {
    wMedia = await videoToWebp(media.data);
  } else {
    wMedia = Buffer.alloc(0);
  }

  if (!wMedia.length) throw new Error("Media sticker vacío.");

  const tmpIn = tempFile("webp");
  const tmpOut = tempFile("webp");
  await fs.writeFile(tmpIn, wMedia);

  const img = new webp.Image();
  const packname = typeof metadata.packname === "string" ? metadata.packname : "Arlette-Bot";
  const author = typeof metadata.author === "string" ? metadata.author : "Melody";
  const packId = metadata.packId?.trim() || randomBytes(12).toString("hex");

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
  try {
    await img.save(tmpOut);
  } catch (err) {
    await fs.rm(tmpOut, { force: true }).catch(() => {});
    throw err;
  }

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
      "-b:a", "32k",
      "-application", "voip",
      "-ac", "1",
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

  try {
    const scraped = await downloadSoundStickerAudio(stickerMsg);
    if (scraped?.length) return await audioToOggOpus(scraped);
  } catch {}

  const soundMedia =
    stickerMsg.soundMessage ||
    stickerMsg.audioMessage ||
    stickerMsg.contextInfo?.quotedMessage?.audioMessage ||
    stickerMsg.contextInfo?.quotedMessage?.soundMessage;
  if (!soundMedia) return null;

  try {
    const stream = await downloadContentFromMessage(soundMedia, "audio");
    const raw = await streamToBuffer(stream, MAX_SOUND_BYTES * 2);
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
    const raw = await streamToBuffer(stream, MAX_MEDIA_BYTES);
    if (!raw.length) return null;
    return await audioToOggOpus(raw);
  } catch {
    return null;
  }
}

export async function resolveStickerSound(options: {
  stickerMsg?: any;
  quotedMessage?: any;
  audioMsg?: any;
  videoMsg?: any;
  includeSavedAudio?: boolean;
  userId?: string;
}): Promise<Buffer | null> {
  if (options.audioMsg) {
    try {
      const stream = await downloadContentFromMessage(options.audioMsg, "audio");
      const raw = await streamToBuffer(stream, MAX_SOUND_BYTES * 2);
      if (raw.length) return await audioToOggOpus(raw);
    } catch {}
  }

  if (options.quotedMessage) {
    try {
      const scrapedQuoted = await downloadSoundStickerAudio(options.quotedMessage);
      if (scrapedQuoted?.length) return await audioToOggOpus(scrapedQuoted);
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
  return isAnimatedWebp(stickerBuffer)
    ? await videoToWebp(stickerBuffer)
    : await imageToWebp(stickerBuffer);
}

function stickerAudioCacheKey(fileSha256: any): string | null {
  if (!fileSha256?.length) return null;
  return Buffer.from(fileSha256).toString("base64");
}

function purgePendingStickerAudio(): void {
  const now = Date.now();
  for (const [key, item] of pendingStickerAudio) {
    if (now - item.createdAt > PENDING_AUDIO_TTL_MS) pendingStickerAudio.delete(key);
  }
  while (pendingStickerAudio.size >= MAX_PENDING_AUDIO) {
    const first = pendingStickerAudio.keys().next().value;
    if (!first) break;
    pendingStickerAudio.delete(first);
  }
}

function installSoundStickerEncoder(): void {
  const StickerMessage: any = (proto as any)?.Message?.StickerMessage;
  if (typeof StickerMessage?.encode !== "function") throw new Error("Baileys no expone StickerMessage.encode.");
  if (StickerMessage.encode[ENCODER_PATCH_SYMBOL]) return;
  const originalEncode = StickerMessage.encode;
  const patchedEncode = function (this: any, message: any, writer: any) {
    const result = originalEncode.call(this, message, writer);
    const key = stickerAudioCacheKey(message?.fileSha256);
    const pending = key ? pendingStickerAudio.get(key) : null;
    if (!pending) return result;
    if (Date.now() - pending.createdAt > PENDING_AUDIO_TTL_MS) {
      pendingStickerAudio.delete(key!);
      return result;
    }
    result.uint32(STICKER_AUDIO_TAG).bytes(pending.bytes);
    return result;
  };
  Object.defineProperty(patchedEncode, ENCODER_PATCH_SYMBOL, { value: true });
  StickerMessage.encode = patchedEncode;
}

function verifyEmbeddedStickerAudio(encodedMessage: Uint8Array): boolean {
  const stickerBytes = readField(Buffer.from(encodedMessage), 26);
  const audioBytes = stickerBytes && readField(stickerBytes, STICKER_AUDIO_FIELD);
  return Boolean(audioBytes?.length);
}

async function computeAudioWaveform(audioBuffer: Buffer): Promise<Uint8Array> {
  const pcm = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || "ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-vn",
      "-f", "s16le", "-ac", "1", "-ar", "8000", "pipe:1"
    ], { stdio: ["pipe", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    let settled = false;
    let stderr = "";
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error("ffmpeg excedió el tiempo límite al calcular la forma de onda."));
    }, FFMPEG_TIMEOUT_MS);
    timer.unref?.();

    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_STDERR_BYTES) stderr += chunk.toString();
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(stderr.trim() || `ffmpeg terminó con código ${code}`));
    });
    child.stdin.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.stdin.end(audioBuffer);
  });

  const samples = Math.floor(pcm.length / 2);
  if (!samples) throw new Error("No pude generar la forma de onda del audio.");
  const bars = 64;
  const values = new Array<number>(bars).fill(0);
  const perBar = Math.max(1, Math.floor(samples / bars));
  for (let bar = 0; bar < bars; bar++) {
    const from = bar * perBar;
    const to = Math.min(samples, from + perBar);
    let sum = 0;
    for (let i = from; i < to; i++) sum += Math.abs(pcm.readInt16LE(i * 2));
    values[bar] = to > from ? sum / (to - from) : 0;
  }
  const peak = Math.max(...values) || 1;
  return Uint8Array.from(values.map((value) => Math.round((value / peak) * 100)));
}

async function getAudioDurationSeconds(audioBuffer: Buffer): Promise<number> {
  const input = tempFile("ogg");
  await fs.writeFile(input, audioBuffer);
  try {
    const raw = await new Promise<string>((resolve, reject) => {
      const child = spawn(process.env.FFPROBE_PATH || "ffprobe", [
        "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", input
      ], { stdio: ["ignore", "pipe", "pipe"] });
      let settled = false;
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill("SIGKILL");
        reject(new Error("ffprobe excedió el tiempo límite."));
      }, FFMPEG_TIMEOUT_MS);
      timer.unref?.();

      child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
      child.stderr.on("data", (chunk: Buffer) => {
        if (stderr.length < MAX_STDERR_BYTES) stderr += chunk.toString();
      });
      child.on("error", (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
      child.on("close", (code: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code === 0) resolve(stdout.trim());
        else reject(new Error(stderr.trim() || "ffprobe falló"));
      });
    });
    const seconds = Number(raw);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("No pude determinar la duración del audio.");
    return Math.max(1, Math.ceil(seconds));
  } finally {
    await fs.rm(input, { force: true }).catch(() => {});
  }
}

export async function sendWebpStickerWithSound(
  sock: any,
  chat: string,
  stickerBuffer: Buffer,
  audioBuffer: Buffer,
  quoted?: any
): Promise<void> {
  if (!sock.user?.id) throw new Error("El bot todavía no está conectado a WhatsApp.");
  if (typeof sock.waUploadToServer !== "function") throw new Error("Baileys no ofrece la carga multimedia requerida.");

  const animated = isAnimatedWebp(stickerBuffer);
  const oggAudio = await audioToOggOpus(audioBuffer);
  const seconds = await getAudioDurationSeconds(oggAudio);
  const mediaOptions = { upload: sock.waUploadToServer, mediaUploadTimeoutMs: 60_000 };
  const [visual, sound] = await Promise.all([
    prepareWAMessageMedia({ sticker: stickerBuffer, isAnimated: animated, width: STICKER_SIZE, height: STICKER_SIZE }, mediaOptions),
    prepareWAMessageMedia({ audio: oggAudio, mimetype: "audio/ogg; codecs=opus", seconds }, mediaOptions)
  ]);

  const stickerMessage = (visual as any)?.stickerMessage;
  const uploadedAudio = (sound as any)?.audioMessage;
  if (!stickerMessage?.fileSha256 || !uploadedAudio?.mediaKey || !uploadedAudio?.fileEncSha256) {
    throw new Error("Baileys no devolvió metadatos cifrados completos de sticker/audio.");
  }

  const audioMessage = (proto as any).Message.AudioMessage.create({
    url: uploadedAudio.url,
    mimetype: "audio/ogg; codecs=opus",
    fileSha256: uploadedAudio.fileSha256,
    fileLength: uploadedAudio.fileLength,
    seconds,
    ptt: true,
    mediaKey: uploadedAudio.mediaKey,
    fileEncSha256: uploadedAudio.fileEncSha256,
    directPath: uploadedAudio.directPath,
    mediaKeyTimestamp: uploadedAudio.mediaKeyTimestamp || Math.floor(Date.now() / 1000),
    waveform: await computeAudioWaveform(oggAudio)
  });

  const key = stickerAudioCacheKey(stickerMessage.fileSha256);
  if (!key) throw new Error("El sticker preparado no tiene fileSha256.");
  purgePendingStickerAudio();
  pendingStickerAudio.set(key, {
    bytes: Buffer.from((proto as any).Message.AudioMessage.encode(audioMessage).finish()),
    createdAt: Date.now()
  });
  installSoundStickerEncoder();
  stickerMessage.isAnimated = animated;

  const generated = generateWAMessageFromContent(chat, visual as any, {
    userJid: sock.user.id,
    ...(quoted ? { quoted } : {})
  });
  const content = generated.message as any;
  if (!content?.stickerMessage || !generated.key?.id) throw new Error("No pude preparar el mensaje de sticker sonoro.");
  if (!verifyEmbeddedStickerAudio((proto as any).Message.encode(content).finish())) {
    throw new Error("La verificación falló: el audio no quedó incrustado en el sticker.");
  }

  Object.defineProperty(content.stickerMessage, AUDIO_SYMBOL, { value: audioMessage, configurable: true });
  await sock.relayMessage(chat, content, { messageId: generated.key.id });
  sock.storeMessage?.(chat, generated.key.id, content);
}
