import { downloadContentFromMessage } from "baileys";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { saveUserAudio, extractStickerSound, extractVideoAudio } from "#stickers";

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default {
  command: ["saveaudio", "guardaraudio", "sa"],
  description: "Guarda audio de un mensaje, video o sticker para usarlo en stickers con sonido.",
  example: "Responde a un video con saveaudio",
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;

    const audioMsg = quotedRaw?.audioMessage || raw?.audioMessage;
    const videoMsg = quotedRaw?.videoMessage || raw?.videoMessage;
    const stkMsg = quotedRaw?.stickerMessage || raw?.stickerMessage;

    if (!audioMsg && !videoMsg && !stkMsg) {
      return ctx.reply(
        `🎀 Responde a un *audio*, *video* o *sticker con sonido* con *${usedPrefix}saveaudio*.`
      );
    }

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    try {
      let audioBuf: Buffer | null = null;

      if (audioMsg) {
        const stream = await downloadContentFromMessage(audioMsg, "audio");
        audioBuf = await streamToBuffer(stream);
      } else if (videoMsg) {
        audioBuf = await extractVideoAudio(videoMsg);
      } else if (stkMsg) {
        audioBuf = await extractStickerSound(stkMsg);
      }

      if (!audioBuf || !audioBuf.length) {
        return ctx.reply(
          videoMsg
            ? "🎀 No encontré una pista de audio válida en ese video."
            : "🎀 No encontré audio válido en ese mensaje."
        );
      }

      saveUserAudio(userKey, audioBuf.toString("base64"));
      return ctx.reply(
        `🌸 Audio guardado para tus stickers con sonido.\n` +
        `> Úsalo con: *${usedPrefix}stickeraudio*`
      );
    } catch (err) {
      console.error("Error en saveaudio:", err);
      return ctx.reply("🎀 No pude guardar el audio.");
    }
  }
};
