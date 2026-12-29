import { downloadMediaMessage } from "baileys";
import { unwrapMessage } from "#helper";
const API_KEY = "soymaycol<3";
const API_URL = "https://bigfrog.giize.com/speech-to-text";

const pending = new Set<string>();

export default {
  command: ["transcribir", "stt"],
  description: "Transcribe un audio a texto.",
  example: "transcribir (respondiendo a un audio)",

  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;

    const reply = (text: string) =>
      sock.sendMessage(chat, { text }, { quoted: msg });

    const react = (text: string) =>
      sock.sendMessage(chat, {
        react: { text, key: msg.key }
      }).catch(() => null);

    const sender =
      msg?.key?.participant ||
      msg?.key?.remoteJid ||
      chat;

    const key = `${chat}:${sender}`;

    if (pending.has(key)) {
      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Espera  a  que  termine  tu  consulta  anterior.`
      );
    }

    const current: any = unwrapMessage(msg.message);
    const context: any = current?.extendedTextMessage?.contextInfo;
    const quoted: any = context?.quotedMessage
      ? unwrapMessage(context.quotedMessage)
      : null;
    const audio = quoted?.audioMessage || current?.audioMessage;

    if (!audio) {
      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ \`𝗥esponde\`  a  un  audio  para  transcribirlo.`
      );
    }

    pending.add(key);

    try {
      await react("⏳");

      const buffer = await downloadMediaMessage(
        { key: msg.key, message: quoted?.audioMessage ? quoted : current },
        "buffer",
        {}
      );

      const mime = audio.mimetype || "audio/ogg";
      const form = new FormData();
      form.append(
        "file",
        new Blob([new Uint8Array(buffer as Buffer)], { type: mime }),
        mime.includes("mp4") ? "audio.m4a" : mime.includes("mpeg") ? "audio.mp3" : "audio.ogg"
      );

      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${API_KEY}`
        },
        body: form,
        signal: AbortSignal.timeout(180000)
      });

      const data: any = await res.json();

      if (!res.ok || !data.status || typeof data.result !== "string") {
        throw new Error(`Respuesta inválida: HTTP ${res.status}`);
      }

      return await reply(data.result);
    } catch (error) {
      console.error("[TRANSCRIBIR]", error);

      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No  pude  transcribir  el  audio.  Inténtalo  nuevamente.`
      );
    } finally {
      pending.delete(key);
      await react("");
    }
  }
};
