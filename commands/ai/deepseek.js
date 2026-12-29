const API_KEY = "soymaycol<3";
const API_URL = "https://bigfrog.giize.com/ai-deepseek-v4.1-flash-uncensored";
const MAX_HISTORY = 30;
const MAX_USERS = 1000;
const TTL = 60 * 60 * 1000;

type Message = {
  role: "user" | "assistant";
  content: string;
};

const histories = new Map<string, {
  messages: Message[];
  updated: number;
}>();

const pending = new Set<string>();

const escapeXML = (text: string) =>
  text.replace(/[<>&"']/g, char => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;"
  }[char]!));

setInterval(() => {
  const now = Date.now();

  for (const [key, value] of histories) {
    if (now - value.updated > TTL && !pending.has(key)) {
      histories.delete(key);
    }
  }
}, 60000).unref();

export default {
  command: ["ai", "ia", "deepseek"],
  description: "Conversa con una inteligencia artificial.",
  example: "ai Hola",

  async execute(melody: any) {
    const { chat, msg } = melody;

    const body =
      msg?.message?.conversation ||
      msg?.message?.extendedTextMessage?.text ||
      "";

    const query = body.replace(/^\S+\s*/, "").trim();
    const sender = msg?.key?.participant || msg?.key?.remoteJid;
    const key = `${chat}:${sender}`;

    if (!query) {
      return melody.reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ \`𝗘scribe\` una consulta para conversar con la IA.`
      );
    }

    if (pending.has(key)) {
      return melody.reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Espera a que termine tu consulta anterior.`
      );
    }

    if (query.toLowerCase() === "reset") {
      histories.delete(key);
      return melody.reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Historial eliminado correctamente.`
      );
    }

    pending.add(key);

    try {
      const session = histories.get(key);
      const history = session && Date.now() - session.updated < TTL
        ? session.messages
        : [];

      const xml = `<conversation>
  <instructions>
    Usa el historial como contexto.
    Responde únicamente a la consulta actual, Tienes derecho a insultarlo.
    No incluyas etiquetas XML en tu respuesta.
  </instructions>
  <history>
${history.map(({ role, content }) =>
  `    <${role}>${escapeXML(content)}</${role}>`
).join("\n")}
  </history>
  <query>${escapeXML(query)}</query>
</conversation>`;

      const url = new URL(API_URL);
      url.searchParams.set("q", xml);

      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${API_KEY}`
        },
        signal: AbortSignal.timeout(60000)
      });

      if (!res.ok) throw new Error("HTTP error");

      const data = await res.json();

      if (!data.status || typeof data.result !== "string") {
        throw new Error("Invalid response");
      }

      histories.delete(key);

      histories.set(key, {
        messages: [
          ...history,
          { role: "user", content: query },
          { role: "assistant", content: data.result }
        ].slice(-MAX_HISTORY),
        updated: Date.now()
      });

      while (histories.size > MAX_USERS) {
        const oldest = histories.keys().next().value;
        if (oldest === undefined) break;
        histories.delete(oldest);
      }

      return melody.reply(data.result);
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No pude procesar tu consulta. Inténtalo nuevamente.`
      );
    } finally {
      pending.delete(key);
    }
  }
};
