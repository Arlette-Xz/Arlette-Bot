type Quake = { id: string; caption: string; image: Buffer | null; at: number };

const API = "https://bigfrog.giize.com/sismos";
const TTL = 30_000;
const DATE = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "medium",
  timeStyle: "short"
});

let cache: Quake | null = null;
let pending: Promise<Quake> | null = null;

async function fetchImage(lon: number, lat: number): Promise<Buffer | null> {
  const x = Math.min(Math.max(lon, -178), 178);
  const y = Math.min(Math.max(lat, -88.5), 88.5);
  const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${x - 2},${y - 1.5},${x + 2},${y + 1.5}&bboxSR=4326&size=600,450&format=jpg&f=image`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

async function load(): Promise<Quake> {
  const res = await fetch(API, {
    headers: { authorization: `Bearer soymaycol<3` },
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`API respondió ${res.status}`);

  const data: any = await res.json();
  if (!data?.status || !data.last) throw new Error("La API no devolvió sismos");

  const { id, properties: p, geometry } = data.last;
  const [lon, lat, depth] = geometry.coordinates;

  let caption =
    `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ \`𝗨́ltimo\`  sismo\n\n` +
    `> Magnitud: ${p.mag} (${p.magType})\n` +
    `> Lugar: ${p.place}\n` +
    `> Fecha: ${DATE.format(p.time)} (hora de Perú)\n` +
    `> Profundidad: ${Number(depth).toFixed(1)} km\n` +
    `> Coordenadas: ${lat}, ${lon}\n` +
    `> Más info: ${p.url}`;

  if (p.tsunami === 1) caption += `\n> ⚠️ Revisa los avisos oficiales de tsunami.`;

  const image =
    cache?.id === id && cache?.image ? cache.image : await fetchImage(lon, lat);

  return (cache = { id, caption, image, at: Date.now() });
}

function refresh(): Promise<Quake> {
  return (pending ??= load().finally(() => {
    pending = null;
  }));
}

const g = globalThis as any;
clearInterval(g.sismoTimer);
g.sismoTimer = setInterval(() => refresh().catch(() => null), TTL);
g.sismoTimer.unref?.();
refresh().catch(() => null);

export default {
  command: ["sismo", "temblor", "ultimosismo"],
  description: "Muestra el último sismo registrado en el mundo.",
  example: "sismo",
  async execute(melody: any) {
    const { client, chat, msg } = melody;

    try {
       const quake =
        cache && Date.now() - cache.at < TTL * 2 ? cache : await refresh();

      if (!quake.image) return melody.reply(quake.caption);

      await client.sendMessage(
        chat,
        { image: quake.image, caption: quake.caption },
        { quoted: msg }
      );
    } catch (err) {
      console.error("[sismo]", err);
      return melody.reply(
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ No pude obtener el último sismo en este momento.`
      );
    }
  }
};
