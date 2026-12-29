const API_KEY = "soymaycol<3";
const API_URL = "https://bigfrog.giize.com/ai-image";

const pending = new Set<string>();

export default {
  command: ["aiimage", "img"],
  description: "Genera una imagen con IA.",
  example: "aiimage Gato",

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
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  lo  que  quieres  generar.`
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
      url.searchParams.set("q", query);

      const res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${API_KEY}`
        },
        signal: AbortSignal.timeout(180000)
      });

      const type = res.headers.get("content-type") || "";

      if (!res.ok || !type.startsWith("image/")) {
        throw new Error(`Respuesta inválida: HTTP ${res.status}`);
      }

      const image = Buffer.from(await res.arrayBuffer());

      return await sock.sendMessage(chat, { image }, { quoted: msg });
    } catch (error) {
      console.error("[AIIMAGE]", error);

      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No  pude  generar  tu  imagen.  Inténtalo  nuevamente.`
      );
    } finally {
      pending.delete(key);
      await react("");
    }
  }
};
