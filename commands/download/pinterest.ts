import { settings } from "#settings";

type PinItem = {
  title: string;
  url: string;
  source: string;
};

async function fetchStephany(query: string): Promise<PinItem[]> {
  const res = await fetch(
    `${settings.apis.stephany.url}/search/pinterest?q=${encodeURIComponent(query)}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(20_000)
    }
  );
  if (!res.ok) return [];
  const json = await res.json();
  if (!json?.status || !Array.isArray(json?.result)) return [];

  return json.result
    .map((item: any) => ({
      title: String(item?.title ?? "Sin título").trim(),
      url: String(item?.img?.url ?? "").trim(),
      source: String(item?.pin_url ?? "").trim()
    }))
    .filter((item: PinItem) => /^https?:\/\//i.test(item.url));
}

async function fetchStellarwa(query: string): Promise<PinItem[]> {
  const res = await fetch(
    `${settings.apis.stellarwa.url}/search/pinterest?query=${encodeURIComponent(query)}&key=${settings.apis.stellarwa.key}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(20_000)
    }
  );
  if (!res.ok) return [];
  const json = await res.json();
  if (!json?.status || !Array.isArray(json?.data)) return [];

  return json.data
    .map((item: any) => ({
      title: String(item?.title ?? "Sin título").trim(),
      url: String(item?.hd ?? item?.mini ?? "").trim(),
      source: String(item?.id ? `https://www.pinterest.com/pin/${item.id}/` : "").trim()
    }))
    .filter((item: PinItem) => /^https?:\/\//i.test(item.url));
}

async function getRandomPin(query: string): Promise<PinItem | null> {
  let items: PinItem[] = [];

  try {
    items = await fetchStephany(query);
  } catch {}

  if (items.length === 0) {
    try {
      items = await fetchStellarwa(query);
    } catch {}
  }

  if (items.length === 0) return null;

  return items[Math.floor(Math.random() * items.length)];
}

export default {
  command: ["pin", "pinterest"],
  description: "Busca y envía una imagen aleatoria de Pinterest.",
  example: "pin gatos",
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    const q = String(melody.text ?? melody.args?.join(" ") ?? "").trim();

    if (!q) {
      return melody.reply(
        `ᗜᗜ ׂ₎📌ິㅤ࣭ㅤׄㅤ \`𝗘scribe\` lo que deseas buscar en Pinterest.`
      );
    }

    const contextInfo = {
      forwardingScore: 1,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363403176894973@newsletter",
        newsletterName: "✰ Midnight - Official Channel",
        serverMessageId: -1
      }
    };

    try {
      const pin = await getRandomPin(q);
      if (!pin) {
        return melody.reply(
          `ᗜᗜ ׂ₎📌ິㅤ࣭ㅤׄㅤ No se encontraron resultados para *${q}*.`
        );
      }

      const caption = (
        `> 𝗣𝗶𝗻𝘁𝗲𝗿𝗲𝘀𝘁  •  *${q}*\n` +
        `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ 📌  \`𝗧ítulo:\` ${pin.title}` +
        (pin.source ? `\n> ${pin.source}` : "")
      ).trimEnd();

      await sock.sendMessage(
        chat,
        {
          image: { url: pin.url },
          caption,
          contextInfo
        },
        { quoted: msg }
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎📌ິㅤ࣭ㅤׄㅤ No pude enviar la imagen en este momento.`
      );
    }
  }
};
