import { downloadContentFromMessage } from "baileys";
import { unwrapMessage } from "#helper";

function toBoldFont(input: string): string {
  const normal = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bold = [
    "𝐀","𝐁","𝐂","𝐃","𝐄","𝐅","𝐆","𝐇","𝐈","𝐉","𝐊","𝐋","𝐌","𝐍","𝐎","𝐏","𝐐","𝐑","𝐒","𝐓","𝐔","𝐕","𝐖","𝐗","𝐘","𝐙",
    "𝐚","𝐛","𝐜","𝐝","𝐞","𝐟","𝐠","𝐡","𝐢","𝐣","𝐤","𝐥","𝐦","𝐧","𝐨","𝐩","𝐪","𝐫","𝐬","𝐭","𝐮","𝐯","𝐰","𝐱","𝐲","𝐳",
    "𝟎","𝟏","𝟐","𝟑","𝟒","𝟓","𝟔","𝟕","𝟖","𝟗"
  ];

  let out = "";
  for (const ch of input) {
    if (ch === "Ñ") {
      out += "𝐍̃";
      continue;
    }
    if (ch === "ñ") {
      out += "𝐧̃";
      continue;
    }
    const idx = normal.indexOf(ch);
    out += idx !== -1 ? bold[idx] : ch;
  }
  return out;
}

async function streamToBuffer(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function getFooter(botName: string): string {
  const fecha = new Date().toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
  return `> ${toBoldFont(botName)}\n> ${toBoldFont(fecha)}`;
}

export default {
  command: ["hidetag", "tag", "htag", "n"],
  description: "Envía un mensaje o multimedia mencionando a todos de forma oculta (solo admins).",
  example: "hidetag Aviso importante",
  admin: true,
  async execute(ctx: any) {
    const { client: sock, chat, msg, groupMetadata, text, settings } = ctx;

    const participants = groupMetadata?.participants || [];
    const mentions = participants.map((p: any) => p.id).filter(Boolean);
    const botName = settings?.name || "Arlette-Bot";
    const footer = getFooter(botName);

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const quotedRaw = contextInfo?.quotedMessage ? unwrapMessage(contextInfo.quotedMessage) : null;
    const hasQuoted = Boolean(quotedRaw && contextInfo?.stanzaId);

    const quotedMsgObj = hasQuoted
      ? {
          key: {
            remoteJid: chat,
            fromMe: false,
            id: contextInfo.stanzaId,
            participant: contextInfo.participant
          },
          message: contextInfo.quotedMessage
        }
      : undefined;

    const typedText = text?.trim() || "";

    if (!typedText && !hasQuoted) {
      return ctx.reply("🎀 Debes escribir un mensaje o responder a uno.");
    }

    const isPoll = Boolean(
      quotedRaw?.pollCreationMessage ||
      quotedRaw?.pollCreationMessageV2 ||
      quotedRaw?.pollCreationMessageV3
    );

    if (isPoll) {
      if (!typedText) {
        return ctx.reply("🎀 A las encuestas solo puedes responderles escribiendo un mensaje.");
      }
      const finalText = `${typedText}\n\n${footer}`;
      return sock.sendMessage(
        chat,
        { text: finalText, mentions },
        { quoted: quotedMsgObj as any }
      );
    }

    if (typedText && hasQuoted) {
      const finalText = `${typedText}\n\n${footer}`;
      return sock.sendMessage(
        chat,
        { text: finalText, mentions },
        { quoted: quotedMsgObj as any }
      );
    }

    if (hasQuoted && quotedRaw) {
      if (quotedRaw.imageMessage) {
        const stream = await downloadContentFromMessage(quotedRaw.imageMessage, "image");
        const buffer = await streamToBuffer(stream);
        const origCaption = quotedRaw.imageMessage.caption || "";
        const caption = origCaption ? `${origCaption}\n\n${footer}` : footer;
        return sock.sendMessage(chat, { image: buffer, caption, mentions }, { quoted: msg });
      }

      if (quotedRaw.videoMessage) {
        const stream = await downloadContentFromMessage(quotedRaw.videoMessage, "video");
        const buffer = await streamToBuffer(stream);
        const origCaption = quotedRaw.videoMessage.caption || "";
        const caption = origCaption ? `${origCaption}\n\n${footer}` : footer;
        return sock.sendMessage(
          chat,
          {
            video: buffer,
            gifPlayback: Boolean(quotedRaw.videoMessage.gifPlayback),
            caption,
            mentions
          },
          { quoted: msg }
        );
      }

      if (quotedRaw.stickerMessage) {
        const stream = await downloadContentFromMessage(quotedRaw.stickerMessage, "sticker");
        const buffer = await streamToBuffer(stream);
        return sock.sendMessage(chat, { sticker: buffer, mentions }, { quoted: msg });
      }

      if (quotedRaw.audioMessage) {
        const stream = await downloadContentFromMessage(quotedRaw.audioMessage, "audio");
        const buffer = await streamToBuffer(stream);
        return sock.sendMessage(
          chat,
          {
            audio: buffer,
            mimetype: quotedRaw.audioMessage.mimetype || "audio/mp4",
            ptt: Boolean(quotedRaw.audioMessage.ptt),
            mentions
          },
          { quoted: msg }
        );
      }

      if (quotedRaw.documentMessage) {
        const stream = await downloadContentFromMessage(quotedRaw.documentMessage, "document");
        const buffer = await streamToBuffer(stream);
        const origCaption = quotedRaw.documentMessage.caption || "";
        const caption = origCaption ? `${origCaption}\n\n${footer}` : footer;
        return sock.sendMessage(
          chat,
          {
            document: buffer,
            mimetype: quotedRaw.documentMessage.mimetype || "application/octet-stream",
            fileName: quotedRaw.documentMessage.fileName || "archivo",
            caption,
            mentions
          },
          { quoted: msg }
        );
      }

      const quotedText =
        quotedRaw.conversation ||
        quotedRaw.extendedTextMessage?.text ||
        "";

      if (!quotedText) {
        return ctx.reply("🎀 No pude obtener el contenido del mensaje citado.");
      }

      return sock.sendMessage(
        chat,
        { text: `${quotedText}\n\n${footer}`, mentions },
        { quoted: msg }
      );
    }

    return sock.sendMessage(
      chat,
      { text: `${typedText}\n\n${footer}`, mentions },
      { quoted: msg }
    );
  }
};
