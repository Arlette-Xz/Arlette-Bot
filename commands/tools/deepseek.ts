const API_KEY = "soymaycol<3";
const API_URL = "https://bigfrog.giize.com/ai-deepseek-v4.1-flash-uncensored";

const MAX_SESSIONS = 15;
const MAX_HISTORY = 15;
const MAX_LENGTH = 6000;
const TTL = 3600000;

type Turn = {
  user: string;
  assistant: string;
};

const sessions = new Map<string, {
  history: Turn[];
  updated: number;
}>();

const pending = new Set<string>();

const escapeXML = (text: string) =>
  text.replace(/[&<>]/g, char =>
    char === "&" ? "&amp;" : char === "<" ? "&lt;" : "&gt;"
  );

setInterval(() => {
  for (const [key, session] of sessions) {
    if (Date.now() - session.updated > TTL && !pending.has(key)) {
      sessions.delete(key);
    }
  }
}, 60000).unref();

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

    if (query.toLowerCase() === "reset") {
      sessions.delete(key);
      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Historial  eliminado  correctamente.`
      );
    }

    pending.add(key);

    try {
      await react("⏳");

      const session = sessions.get(key);
      const history = session && Date.now() - session.updated < TTL
        ? [...session.history]
        : [];

      const buildXML = () =>
        `<conversation><history>${history.map(turn =>
          `<user>${escapeXML(turn.user)}</user><assistant>${escapeXML(turn.assistant)}</assistant>`
        ).join("")}</history><query>${escapeXML(query)}</query><instructions>Responde directamente usando el contexto, sin XML ni razonamiento innecesario.</instructions></conversation>`;

      const url = new URL(API_URL);
      url.searchParams.set("q", buildXML());

      while (url.href.length > MAX_LENGTH && history.length) {
        history.shift();
        url.searchParams.set("q", buildXML());
      }

      if (url.href.length > MAX_LENGTH) {
        return reply("La consulta es demasiado extensa.");
      }

      const res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${API_KEY}`
        },
        signal: AbortSignal.timeout(180000)
      });

      const data = await res.json();

      if (!res.ok || !data.status || typeof data.result !== "string") {
        throw new Error(`Respuesta inválida: HTTP ${res.status}`);
      }

      history.push({
        user: query,
        assistant: data.result
      });

      sessions.delete(key);
      sessions.set(key, {
        history: history.slice(-MAX_HISTORY),
        updated: Date.now()
      });

      while (sessions.size > MAX_SESSIONS) {
        const oldest = sessions.keys().next().value;
        if (oldest === undefined) break;
        sessions.delete(oldest);
      }

      return await reply(data.result);
    } catch (error) {
      console.error("[AI]", error);

      return reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No  pude  procesar  tu  consulta.  Inténtalo  nuevamente.`
      );
    } finally {
      pending.delete(key);
      await react("");
    }
  }
};
