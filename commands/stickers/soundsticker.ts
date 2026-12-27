import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { downloadContentFromMessage } from "baileys";
import { unwrapMessage } from "#helper";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function toOggOpus(inputBuffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const tmpIn = path.join(tmpdir(), `${randomBytes(6).toString("hex")}.bin`);
    const tmpOut = path.join(tmpdir(), `${randomBytes(6).toString("hex")}.ogg`);

    fs.writeFile(tmpIn, inputBuffer)
      .then(() => {
        const child = spawn(
          "ffmpeg",
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            tmpIn,
            "-vn",
            "-c:a",
            "libopus",
            "-ac",
            "1",
            "-b:a",
            "48k",
            "-t",
            "30",
            "-avoid_negative_ts",
            "make_zero",
            tmpOut
          ],
          { stdio: ["ignore", "ignore", "pipe"] }
        );

        let stderr = "";
        child.stderr.on("data", (d) => {
          stderr += d.toString();
        });
        child.on("error", reject);
        child.on("close", async (code) => {
          await fs.rm(tmpIn, { force: true }).catch(() => {});
          if (code !== 0) {
            await fs.rm(tmpOut, { force: true }).catch(() => {});
            reject(new Error(stderr.trim() || `ffmpeg falló con código ${code}`));
            return;
          }
          try {
            const out = await fs.readFile(tmpOut);
            await fs.rm(tmpOut, { force: true }).catch(() => {});
            resolve(out);
          } catch (err) {
            reject(err);
          }
        });
      })
      .catch(reject);
  });
}

export default {
  command: ["saudio", "soundsticker", "stickerconaudio"],
  description: "Envía un sticker con sonido usando el soporte nativo de Baileys.",
  example: "saudio",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const stkMsg = quotedRaw?.stickerMessage || raw?.stickerMessage;
    const audioMsg = quotedRaw?.audioMessage || raw?.audioMessage;

    if (!stkMsg || !audioMsg) {
      return ctx.reply(
        `🎀 Responde a un *sticker* o *audio* con *${usedPrefix}ss*.\n` +
        `> Tip: responde a un sticker y asegúrate de incluir o responder a un audio (máx. 30s).`
      );
    }

    try {
      const [stkStream, audStream] = await Promise.all([
        downloadContentFromMessage(stkMsg, "sticker"),
        downloadContentFromMessage(audioMsg, "audio")
      ]);

      const [stickerBuf, rawAudioBuf] = await Promise.all([
        streamToBuffer(stkStream),
        streamToBuffer(audStream)
      ]);

      const oggAudio = await toOggOpus(rawAudioBuf);
      if (oggAudio.byteLength > 1024 * 1024) {
        return ctx.reply("🎀 El audio supera el límite de 1 MB para stickers con sonido.");
      }

      await sock.sendMessage(
        chat,
        {
          sticker: stickerBuf,
          sound: oggAudio
        },
        { quoted: msg }
      );
    } catch (err) {
      console.error("Error en soundsticker:", err);
      return ctx.reply("🎀 No pude enviar el sticker con sonido.");
    }
  }
};
