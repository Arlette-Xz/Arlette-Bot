import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { downloadContentFromMessage } from "baileys";

const execFileAsync = promisify(execFile);

export default {
  command: ["toimg", "toimage", "aimg"],
  description: "Convierte un sticker citado en una imagen.",
  example: "toimg",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;

    const contextInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const quoted = contextInfo?.quotedMessage;
    const stickerMsg = quoted?.stickerMessage;

    if (!stickerMsg) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ \`𝗥esponde\`  a  un  sticker  para  convertirlo  en  imagen.`
      );
    }

    if (stickerMsg.isAnimated) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Este comando solo funciona con stickers estáticos.`
      );
    }

    const tmpDir = os.tmpdir();
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inputPath = path.join(tmpDir, `stk_${id}.webp`);
    const outputPath = path.join(tmpDir, `img_${id}.png`);

    try {
      const stream = await downloadContentFromMessage(stickerMsg, "sticker");
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      await fs.promises.writeFile(inputPath, Buffer.concat(chunks));

      await execFileAsync("ffmpeg", ["-y", "-i", inputPath, outputPath]);
      const pngBuffer = await fs.promises.readFile(outputPath);

      await sock.sendMessage(
        chat,
        {
          image: pngBuffer,
          caption: `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Aquí tienes tu imagen.`
        },
        { quoted: msg }
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No pude convertir el sticker a imagen. Verifica que ffmpeg esté instalado.`
      );
    } finally {
      await fs.promises.unlink(inputPath).catch(() => null);
      await fs.promises.unlink(outputPath).catch(() => null);
    }
  }
};
