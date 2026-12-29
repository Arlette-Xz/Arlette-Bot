import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { settings } from "#settings";

const TT_URL_RE = /^https?:\/\/(?:www\.|vm\.|vt\.)?tiktok\.com\/\S+/i;
const FFMPEG_TIMEOUT_MS = 60_000;

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return "--:--";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function tempPath(ext: string): string {
  return path.join(tmpdir(), `arlette_ttmp3_${randomBytes(6).toString("hex")}.${ext}`);
}

function toOggOpusFile(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        inputPath,
        "-vn",
        "-c:a",
        "libopus",
        "-b:a",
        "64k",
        "-ar",
        "48000",
        "-ac",
        "1",
        "-avoid_negative_ts",
        "make_zero",
        outputPath
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );

    let done = false;
    let stderr = "";
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill("SIGKILL");
      reject(new Error("ffmpeg tardó demasiado al convertir el audio"));
    }, FFMPEG_TIMEOUT_MS);
    timer.unref?.();

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString();
    });

    child.on("error", (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `ffmpeg falló (código ${code})`));
    });
  });
}

async function fetchTikTokMp3(url: string) {
  const res = await fetch(
    `${settings.apis.stephany.url}/dl/tiktokmp3?url=${encodeURIComponent(url)}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(25_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json?.status || !json?.result?.download) return null;
  return json.result;
}

async function findTikTokUrlByText(query: string): Promise<string | null> {
  const res = await fetch(
    `${settings.apis.stephany.url}/dl/tiktokplay?q=${encodeURIComponent(query)}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(25_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const link = json?.result?.link_encontrado;
  return typeof link === "string" && /^https?:\/\//i.test(link) ? link : null;
}

export default {
  command: ["ttmp3", "ttaudio", "tiktokmp3"],
  description: "Busca y descarga audio MP3 de TikTok.",
  example: "ttmp3 https://www.tiktok.com/@usuario/video/123",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    let inFile = "";
    let outFile = "";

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
      const q = String(melody.text ?? melody.args?.join(" ") ?? "").trim();
      if (!q) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el enlace o texto de TikTok para obtener el audio.`
        );
      }

      const targetUrl = TT_URL_RE.test(q) ? q : await findTikTokUrlByText(q);
      if (!targetUrl) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*.`
        );
      }

      const data = await fetchTikTokMp3(targetUrl);
      if (!data) {
        return melody.reply(
          `ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ No se pudo obtener el audio de ese enlace.`
        );
      }

      const title = String(data.titulo ?? "Sin título").trim();
      const author = String(data.autor ?? "Desconocido").trim();
      const duration = formatDuration(Number(data.duracion));
      const cover = String(data.portada ?? "").trim();
      const audioUrl = String(data.download).trim();

      const caption = (
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*\n\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝘂𝘁𝗼𝗿: ${author}\n` +
        ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗗𝘂𝗿𝗮𝗰𝗶𝗼́𝗻: ${duration}`
      ).trimEnd();

      if (cover) {
        sock
          .sendMessage(
            chat,
            { image: { url: cover }, caption, contextInfo },
            { quoted: msg }
          )
          .catch(() => {});
      } else {
        sock
          .sendMessage(chat, { text: caption, contextInfo }, { quoted: msg })
          .catch(() => {});
      }

      const audioRes = await fetch(audioUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(45_000)
      });
      if (!audioRes.ok) throw new Error(`HTTP ${audioRes.status}`);

      const rawBuf = Buffer.from(await audioRes.arrayBuffer());
      if (rawBuf.length < 1024) {
        throw new Error("El archivo descargado está vacío o incompleto");
      }

      inFile = tempPath("bin");
      outFile = tempPath("ogg");
      await fs.writeFile(inFile, rawBuf);
      await toOggOpusFile(inFile, outFile);

      const audioBuffer = await fs.readFile(outFile);

      await sock
        .sendMessage(
          chat,
          {
            audio: audioBuffer,
            mimetype: "audio/ogg; codecs=opus",
            ptt: false
          },
          { quoted: msg, mediaUploadTimeoutMs: 120_000 }
        )
        .catch((err: any) => {
          melody
            .reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ Error al enviar audio: ${err?.message || "desconocido"}`)
            .catch(() => {});
        })
        .finally(() => {
          void fs.rm(inFile, { force: true }).catch(() => {});
          void fs.rm(outFile, { force: true }).catch(() => {});
        });
    } catch (e: any) {
      if (inFile) void fs.rm(inFile, { force: true }).catch(() => {});
      if (outFile) void fs.rm(outFile, { force: true }).catch(() => {});
      melody
        .reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ Error al descargar audio: ${e?.message || "desconocido"}`)
        .catch(() => {});
    }
  }
};
