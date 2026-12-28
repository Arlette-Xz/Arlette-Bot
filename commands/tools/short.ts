export default {
  command: ["short", "acortar", "tinyurl"],
  description: "Acorta un enlace largo.",
  example: "short https://github.com/Arlette-Xz/Arlette-Bot",
  async execute(melody: any) {
    const { text } = melody;

    const link = (text || "").trim();
    if (!link || (!link.startsWith("http://") && !link.startsWith("https://"))) {
      return melody.reply(
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ \`𝗣ega\`  un  enlace  válido  que  empiece  con  http://  o  https://.`
      );
    }

    try {
      const url = `https://tinyurl.com/api-create.php?url=${encodeURIComponent(link)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Error al acortar");
      const shortUrl = (await res.text()).trim();

      return melody.reply(
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ Enlace acortado:\n> ${shortUrl}`
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ No pude acortar el enlace en este momento.`
      );
    }
  }
};
