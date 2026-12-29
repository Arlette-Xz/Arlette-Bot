export default {
  command: ["sismo", "temblor", "ultimosismo"],
  description: "Muestra el último sismo registrado en el mundo.",
  example: "sismo",
  async execute(melody: any) {
    try {
      const res = await fetch("https://bigfrog.giize.com/sismos", {
        headers: {
          authorization: `Bearer ${process.env.BIG_FROG_API_KEY}`
        }
      });
      if (!res.ok) throw new Error(`Error ${res.status}`);

      const data: any = await res.json();
      if (!data.status || !data.last) throw new Error("Sin datos");

      const { properties: p, geometry } = data.last;
      const [lon, lat, depth] = geometry.coordinates;

      const cLon = Math.min(Math.max(lon, -178), 178);
      const cLat = Math.min(Math.max(lat, -88.5), 88.5);
      const bbox = [cLon - 2, cLat - 1.5, cLon + 2, cLat + 1.5]
        .map((n) => n.toFixed(4))
        .join(",");

      const mapUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&size=800,600&format=png&f=image`;

      const date = new Date(p.time).toLocaleString("es-PE", {
        timeZone: "America/Lima",
        dateStyle: "medium",
        timeStyle: "short"
      });

      let caption =
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ \`𝗨́ltimo\`  sismo\n\n` +
        `> Magnitud: ${p.mag} (${p.magType})\n` +
        `> Lugar: ${p.place}\n` +
        `> Fecha: ${date} (hora de Perú)\n` +
        `> Profundidad: ${depth.toFixed(1)} km\n` +
        `> Coordenadas: ${lat}, ${lon}\n` +
        `> Más info: ${p.url}`;

      if (p.tsunami === 1) {
        caption += `\n> ⚠️ Revisa los avisos oficiales de tsunami.`;
      }

      
      return await melody.reply({ image: { url: mapUrl }, caption });
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ No pude obtener el último sismo en este momento.`
      );
    }
  }
};
