import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import webp from "node-webpmux";

const STICKER_SIZE = 512;
const VIDEO_MAX_SECONDS = 20;

export interface StickerExifMetadata {
  packname?: string;
  author?: string;
  categories?: string[];
}

export interface StickerMediaInput {
  mimetype: string;
  data: Buffer;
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
