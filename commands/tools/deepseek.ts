const API_KEY = "soymaycol<3";
const API_URL = "https://bigfrog.giize.com/ai-deepseek-v4.1-flash-uncensored";

const pending = new Set<string>();

export default {
  command: ["ai", "ia", "deepseek"],
  description: "Conversa con una inteligencia artificial.",
  example: "ai Hola",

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
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  una  consulta  para  conversar  con  la  IA.`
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

            const raw = await res.text();
      let data: any;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(`HTTP ${res.status}, no es JSON: ${raw.slice(0, 200)}`);
      }

      if (!res.ok || !data.status || typeof data.result !== "string") {
        throw new Error(`HTTP ${res.status}: ${raw.slice(0, 200)}`);
      }

      return await reply(data.result);
    } catch (error: any) {
      console.error("[AI]", error);

      const detalle = String(error?.cause?.message || error?.message || error)
        .replaceAll(API_KEY || "TU_API_KEY", "***");

      return reply(`Error temporal: ${detalle}`);
    }
      

      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No  pude  procesar  tu  consulta.  Inténtalo  nuevamente.`
      );
    } finally {
      pending.delete(key);
      await react("");
    }
  }
};
