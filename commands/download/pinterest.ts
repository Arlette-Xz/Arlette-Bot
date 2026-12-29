import { settings } from "#settings";

type PinItem = {
  title: string;
  url: string;
  author: string;
  extra: string;
  likes: string;
};

type PinResult = {
  pin: PinItem;
  buffer: Buffer;
};

const MAX_RETRIES = 2;

function formatDate(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.trim();
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatLikes(num?: number): string {
  if (!num || !Number.isFinite(num)) return "0";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function downloadImage(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Referer: "https://www.pinterest.com/"
      },
      signal: AbortSignal.timeout(8_000)
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 512 ? buf : null;
  } catch {
    return null;
  }
}

async function pickValidPin(items: PinItem[]): Promise<PinResult> {
  const candidates = shuffle(items).slice(0, 4);
  const attempts = candidates.map(async (pin) => {
    const buffer = await downloadImage(pin.url);
    if (!buffer) throw new Error("Sin buffer");
    return { pin, buffer };
  });
  return Promise.any(attempts);
}

async function fetchStephany(query: string): Promise<PinResult> {
  const res = await fetch(
    `${settings.apis.stephany.url}/search/pinterest?q=${encodeURIComponent(query)}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(10_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json?.status || !Array.isArray(json?.result)) throw new Error("Sin resultados");

  const items: PinItem[] = json.result
    .map((item: any) => ({
      title: String(item?.title ?? "Sin título").trim(),
      url: String(item?.img?.url ?? "").trim(),
      author: "",
      extra: String(item?.tablero ?? "").trim(),
      likes: ""
    }))
    .filter((item: PinItem) => /^https?:\/\//i.test(item.url));

  if (items.length === 0) throw new Error("Lista vacía");
  return pickValidPin(items);
}

async function fetchStellarwa(query: string): Promise<PinResult> {
  const res = await fetch(
    `${settings.apis.stellarwa.url}/search/pinterest?query=${encodeURIComponent(query)}&key=${settings.apis.stellarwa.key}`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(10_000)
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json?.status || !Array.isArray(json?.data)) throw new Error("Sin resultados");

  const items: PinItem[] = json.data
    .map((item: any) => ({
      title: String(item?.title ?? "Sin título").trim(),
      url: String(item?.hd ?? item?.mini ?? "").trim(),
      author: String(item?.full_name ?? item?.username ?? "").trim(),
      extra: item?.created ? formatDate(String(item.created)) : "",
      likes: item?.likes !== undefined ? formatLikes(Number(item.likes)) : ""
    }))
    .filter((item: PinItem) => /^https?:\/\//i.test(item.url));

  if (items.length === 0) throw new Error("Lista vacía");
  return pickValidPin(items);
}

async function getRandomPinBuffer(query: string): Promise<PinResult> {
  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      return await Promise.any([fetchStephany(query), fetchStellarwa(query)]);
    } catch {}
  }

  try {
    return await fetchStephany(query);
  } catch {}

  return await fetchStellarwa(query);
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
      const { pin, buffer } = await getRandomPinBuffer(q);
      const lines = [
        `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *${pin.title}*`,
        ``
      ];

      if (pin.author) lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗔𝘂𝘁𝗼𝗿: ${pin.author}`);
      if (pin.likes) lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗟𝗶𝗸𝗲𝘀: ${pin.likes}`);
      if (pin.extra) {
        const label = pin.author ? "𝗙𝗲𝗰𝗵𝗮" : "𝗧𝗮𝗯𝗹𝗲𝗿𝗼";
        lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   ${label}: ${pin.extra}`);
      }
      lines.push(` ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗕𝘂́𝘀𝗾𝘂𝗲𝗱𝗮: ${q}`);

      await sock.sendMessage(
        chat,
        {
          image: buffer,
          caption: lines.join("\n").trimEnd(),
          contextInfo
        },
        { quoted: msg }
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎📌ິㅤ࣭ㅤׄㅤ No pude obtener una imagen válida para *${q}*.`
      );
    }
  }
};
