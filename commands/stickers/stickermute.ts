import { downloadContentFromMessage } from "baileys";
import { unwrapMessage } from "#helper";
import { stripStickerSound } from "#stickers";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default {
  command: ["stickermute", "mutesticker", "sinaudio"],
  description: "Reenvía un sticker citado sin sonido.",
  example: "stickermute",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;
    const stkMsg = quotedRaw?.stickerMessage || raw?.stickerMessage;

    if (!stkMsg) {
      return ctx.reply(`🎀 Responde a un *sticker* con *${usedPrefix}stickermute*.`);
    }

    try {
      const stream = await downloadContentFromMessage(stkMsg, "sticker");
      const stkBuf = await streamToBuffer(stream);
      const cleanSticker = await stripStickerSound(stkBuf);

      await sock.sendMessage(chat, { sticker: cleanSticker }, { quoted: msg });
    } catch (err) {
      console.error("Error en stickermute:", err);
      return ctx.reply("🎀 No pude quitar el sonido del sticker.");
    }
  }
};
