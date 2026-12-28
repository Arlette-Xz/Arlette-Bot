export default {
  command: ["clima", "weather"],
  description: "Muestra el clima actual de una ciudad.",
  example: "clima Madrid",
  async execute(melody: any) {
    const { text } = melody;

    const city = (text || "").trim();
    if (!city) {
      return melody.reply(
        `ᗜᗜ ׂ₎🌷ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  el  nombre  de  una  ciudad  para  ver  el  clima.`
      );
    }

    try {
      const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=es`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Error de clima");
      const data = await res.json();
      const current = data?.current_condition?.[0];
      if (!current) throw new Error("Sin datos");

      const desc =
        current.lang_es?.[0]?.value ||
        current.weatherDesc?.[0]?.value ||
        "Desconocido";
      const temp = current.temp_C;
      const feelsLike = current.FeelsLikeC;
      const humidity = current.humidity;
      const wind = current.windspeedKmph;

      return melody.reply(
        `ᗜᗜ ׂ₎🌷ິㅤ࣭ㅤׄㅤ *Clima en ${city}*\n\n` +
        `> *Estado:* ${desc}\n` +
        `> *Temperatura:* ${temp}°C\n` +
        `> *Sensación:* ${feelsLike}°C\n` +
        `> *Humedad:* ${humidity}%\n` +
        `> *Viento:* ${wind} km/h`
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🌷ິㅤ࣭ㅤׄㅤ No pude obtener el clima para *${city}*.`
      );
    }
  }
};
