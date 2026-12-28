export default {
  command: ["wiki", "wikipedia"],
  description: "Busca un resumen rápido en Wikipedia.",
  example: "wiki México",
  async execute(melody: any) {
    const { text } = melody;

    const query = (text || "").trim();
    if (!query) {
      return melody.reply(
        `ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  lo  que  deseas  buscar  en  Wikipedia.`
      );
    }

    try {
      const url = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;
      const res = await fetch(url);
      if (!res.ok) {
        return melody.reply(
          `ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ No encontré resultados para *${query}*.`
        );
      }

      const data = await res.json();
      if (!data?.extract) {
        return melody.reply(
          `ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ No encontré un resumen para *${query}*.`
        );
      }

      const title = data.title || query;
      const extract = data.extract;
      const pageUrl = data.content_urls?.desktop?.page || "";

      return melody.reply(
        `ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ *${title}*\n\n` +
        `> ${extract}` +
        (pageUrl ? `\n\n> ${pageUrl}` : "")
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ Ocurrió un error al consultar Wikipedia.`
      );
    }
  }
};
