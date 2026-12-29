import { spawn } from "node:child_process";
const API_KEY = "soymaycol<3";
const API_URL = "https://bigfrog.giize.com/neutts";

const pending = new Set<string>();

// Convierte el PCM (16 bits, mono) a nota de voz con ffmpeg
const toOpus = (pcm: Buffer, rate: number) =>
  new Promise<Buffer>((resolve, reject) => {
    const ff = spawn("ffmpeg", [
      "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", "pipe:0",
      "-c:a", "libopus", "-f", "ogg", "pipe:1"
    ]);
    const out: Buffer[] = [];

    ff.stdout.on("data", (d) => out.push(d));
    ff.stderr.resume();
    ff.on("error", reject);
    ff.stdin.on("error", reject);
    ff.on("close", (code) =>
      code === 0
        ? resolve(Buffer.concat(out))
        : reject(new Error(`ffmpeg salió con código ${code}`))
    );
    ff.stdin.end(pcm);
  });

export default {
  command: ["tts", "voz"],
  description: "Convierte texto en voz.",
  example: "tts Hola",

  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;

    const reply = (text: string) =>
      sock.sendMessage(chat, { text }, { quoted: msg });

    const react = (text: string) =>
      sock.sendMessage(chat, {
        react: { text, key: msg.key }
      }).catch(() => null);

    const body =
      msg?.message?.conversation ||
      msg?.message?.extendedTextMessage?.text ||
      msg?.message?.imageMessage?.caption ||
      "";

    const query = (
      typeof melody.text === "string" && melody.text.trim()
        ? melody.text
        : Array.isArray(melody.args)
          ? melody.args.join(" ")
          : body.replace(/^\S+\s*/, "")
    ).trim();

    const sender =
      msg?.key?.participant ||
      msg?.key?.remoteJid ||
      chat;

    const key = `${chat}:${sender}`;

    if (!query) {
      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  el  texto  que  quieres  convertir  en  voz.`
      );
    }

    if (pending.has(key)) {
      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Espera  a  que  termine  tu  consulta  anterior.`
      );
    }

    pending.add(key);

    try {
      await react("⏳");

      const url = new URL(API_URL);
      url.searchParams.set("text", query);
      url.searchParams.set("format", "sse");

      const res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${API_KEY}`
        },
        signal: AbortSignal.timeout(180000)
      });

      if (!res.ok) {
        throw new Error(`Respuesta inválida: HTTP ${res.status}`);
      }

      const chunks: Buffer[] = [];
      let rate = 24000;
      let done = false;

      for (const event of (await res.text()).split(/\r?\n\r?\n/)) {
        const type = event.match(/^event:\s*(.+)$/m)?.[1]?.trim();
        const raw = event.match(/^data:\s*(.+)$/m)?.[1];

        if (type === "done") done = true;
        if (type !== "chunk" || !raw) continue;

        const data = JSON.parse(raw);
        rate = data.rate || rate;
        chunks.push(Buffer.from(data.audio, "base64"));
      }

      if (!done || !chunks.length) {
        throw new Error("Audio incompleto");
      }

      const audio = await toOpus(Buffer.concat(chunks), rate);

      return await sock.sendMessage(
        chat,
        { audio, mimetype: "audio/ogg; codecs=opus", ptt: true },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[TTS]", error);

      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No  pude  generar  el  audio.  Inténtalo  nuevamente.`
      );
    } finally {
      pending.delete(key);
      await react("");
    }
  }
};
