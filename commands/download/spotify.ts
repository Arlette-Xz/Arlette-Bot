import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { settings } from "#settings";

const SP_URL_RE = /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?track\/[a-zA-Z0-9]+/i;
const FFMPEG_TIMEOUT_MS = 60_000;

function tempPath(ext: string): string {
  return path.join(tmpdir(), `arlette_sp_${randomBytes(6).toString("hex")}.${ext}`);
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

async function searchSpotify(query: string) {
  const res = await fetch(
    `${settings.apis.alyacore.url}/search/spotify?query=${encodeURIComponent(query)}&key=${settings.apis.alyacore.key}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const tracks = json?.results?.tracks;
  if (!json?.status || !Array.isArray(tracks) || tracks.length === 0) {
    return null;
  }
  return tracks[0];
}

async function getSpotifyDownload(trackUrl: string) {
  const res = await fetch(
    `${settings.apis.stephany.url}/dl/spotify?url=${encodeURIComponent(trackUrl)}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(30_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const track = json?.result?.tracks?.[0];
  if (!json?.status || !track?.download) {
    throw new Error("No se pudo obtener el enlace de descarga");
  }
  return {
    title: String(track.title ?? json.result.title ?? "Sin título").trim(),
    artist: String(track.artist ?? json.result.artist ?? "Desconocido").trim(),
    album: String(track.album ?? "").trim(),
    duration: String(track.duration ?? json.result.total_duration ?? "--:--").trim(),
    cover: String(track.cover ?? json.result.cover ?? "").trim(),
    download: String(track.download).trim()
  };
}

export default {
  command: ["spotify", "sp", "spotidl"],
  description: "Busca y descarga canciones de Spotify.",
  example: "spotify tek it",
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
          `ᗜᗜ ׂ₎💚ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el título o enlace de Spotify que deseas buscar.`
        );
      }

      const isDirectUrl = SP_URL_RE.test(q);
      const searchTrack = isDirectUrl ? null : await searchSpotify(q);

      if (!isDirectUrl && !searchTrack) {
        return melody.reply(
          `ᗜᗜ ׂ₎💚ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*.`
        );
      }

      const trackUrl = isDirectUrl ? q : String(searchTrack.url).trim();
      const infoPromise = getSpotifyDownload(trackUrl);
      infoPromise.catch(() => {});

      if (searchTrack) {
        const title = String(searchTrack.title ?? "Sin título").trim();
        const artist = String(searchTrack.artist ?? "Desconocido").trim();
        const album = String(searchTrack.album ?? "").trim();
        const duration = String(searchTrack.duration ?? "--:--").trim();
        const thumbnail = String(searchTrack.thumbnail ?? "").trim();

        const lines = [
          `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${title}*`,
          ``,
          ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝗿𝘁𝗶𝘀𝘁𝗮: ${artist}`
        ];
        if (album) lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔́𝗹𝗯𝘂𝗺: ${album}`);
        lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗗𝘂𝗿𝗮𝗰𝗶𝗼́𝗻: ${duration}`);

        const caption = lines.join("\n").trimEnd();

        if (thumbnail) {
          sock
            .sendMessage(
              chat,
              { image: { url: thumbnail }, caption, contextInfo },
              { quoted: msg }
            )
            .catch(() => {});
        } else {
          sock
            .sendMessage(chat, { text: caption, contextInfo }, { quoted: msg })
            .catch(() => {});
        }
      }

      const dlInfo = await infoPromise;

      if (isDirectUrl) {
        const lines = [
          `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${dlInfo.title}*`,
          ``,
          ` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝗿𝘁𝗶𝘀𝘁𝗮: ${dlInfo.artist}`
        ];
        if (dlInfo.album) lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔́𝗹𝗯𝘂𝗺: ${dlInfo.album}`);
        lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗗𝘂𝗿𝗮𝗰𝗶𝗼́𝗻: ${dlInfo.duration}`);

        const caption = lines.join("\n").trimEnd();

        if (dlInfo.cover) {
          sock
            .sendMessage(
              chat,
              { image: { url: dlInfo.cover }, caption, contextInfo },
              { quoted: msg }
            )
            .catch(() => {});
        } else {
          sock
            .sendMessage(chat, { text: caption, contextInfo }, { quoted: msg })
            .catch(() => {});
        }
      }

      const audioRes = await fetch(dlInfo.download, {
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
            .reply(`ᗜᗜ ׂ₎💚ິㅤ࣭ㅤׄㅤ Error al enviar audio: ${err?.message || "desconocido"}`)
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
        .reply(`ᗜᗜ ׂ₎💚ິㅤ࣭ㅤׄㅤ Error al descargar audio: ${e?.message || "desconocido"}`)
        .catch(() => {});
    }
  }
};
