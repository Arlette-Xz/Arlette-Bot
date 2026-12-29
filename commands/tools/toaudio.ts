import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { downloadContentFromMessage } from "baileys";

const execFileAsync = promisify(execFile);

export default {
  command: ["toaudio", "tomp3", "toogg", "aaudio"],
  description: "Extrae el audio de un video o nota de voz citada.",
  example: "toaudio",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;

    const contextInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const quoted = contextInfo?.quotedMessage;
    const videoMsg = quoted?.videoMessage;
    const audioMsg = quoted?.audioMessage;

    if (!videoMsg && !audioMsg) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎧ິㅤ࣭ㅤׄㅤ \`𝗥esponde\`  a  un  video  o  audio  para  extraer  el  audio.`
      );
    }

    const tmpDir = os.tmpdir();
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inputPath = path.join(tmpDir, `in_${id}.${videoMsg ? "mp4" : "ogg"}`);
    const outputPath = path.join(tmpDir, `out_${id}.ogg`);

    try {
      const mediaType = videoMsg ? "video" : "audio";
      const mediaMsg = videoMsg || audioMsg;
      const stream = await downloadContentFromMessage(mediaMsg, mediaType);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      await fs.promises.writeFile(inputPath, Buffer.concat(chunks));

      await execFileAsync("ffmpeg", [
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
      ]);

      const audioBuffer = await fs.promises.readFile(outputPath);

      await sock.sendMessage(
        chat,
        {
          audio: audioBuffer,
          mimetype: "audio/ogg; codecs=opus",
          ptt: false
        },
        { quoted: msg }
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🎧ິㅤ࣭ㅤׄㅤ No pude convertir el archivo a audio. Verifica que ffmpeg esté instalado.`
      );
    } finally {
      await fs.promises.unlink(inputPath).catch(() => null);
      await fs.promises.unlink(outputPath).catch(() => null);
    }
  }
};
