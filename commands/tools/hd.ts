import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { downloadContentFromMessage } from "baileys";

const execFileAsync = promisify(execFile);

export default {
  command: ["hd", "remini", "enhance"],
  description: "Reenvía una imagen citada en calidad HD.",
  example: "hd",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;

    const contextInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const quoted = contextInfo?.quotedMessage;
    const imageMsg = quoted?.imageMessage || msg?.message?.imageMessage;

    if (!imageMsg) {
      return melody.reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ \`𝗥esponde\`  a  una  imagen  para  enviarla  en  HD.`
      );
    }

    const tmpDir = os.tmpdir();
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const standardPath = path.join(tmpDir, `std_${id}.jpg`);
    const hdPath = path.join(tmpDir, `hd_${id}.jpg`);

    try {
      const stream = await downloadContentFromMessage(imageMsg, "image");
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      const standardBuffer = Buffer.concat(chunks);
      await fs.promises.writeFile(standardPath, standardBuffer);

      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        standardPath,
        "-vf",
        "scale=iw*2:ih*2:flags=lanczos",
        "-q:v",
        "2",
        hdPath
      ]);

      const hdBuffer = await fs.promises.readFile(hdPath);

      const sent = await sock.sendMessage(
        chat,
        { image: standardBuffer },
        { quoted: msg }
      );
      if (sent) {
        await sock.sendMessage(chat, {
          image: hdBuffer,
          association: { type: "HD", parent: sent }
        });
      }
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No pude procesar la imagen en HD. Verifica que ffmpeg esté instalado.`
      );
    } finally {
      await fs.promises.unlink(standardPath).catch(() => null);
      await fs.promises.unlink(hdPath).catch(() => null);
    }
  }
};
