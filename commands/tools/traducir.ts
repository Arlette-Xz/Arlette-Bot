export default {
  command: ["traducir", "tr", "translate"],
  description: "Traduce un texto o mensaje citado al idioma indicado.",
  example: "tr en Hola mundo",
  async execute(melody: any) {
    const { msg, args = [] } = melody;

    const quotedText =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
      "";

    let lang = "es";
    let textToTranslate = "";

    if (args.length > 0 && args[0].length === 2) {
      lang = args[0].toLowerCase();
      textToTranslate = args.slice(1).join(" ").trim() || quotedText;
    } else {
      textToTranslate = args.join(" ").trim() || quotedText;
    }

    if (!textToTranslate) {
      return melody.reply(
        `ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  o  responde  a  un  mensaje  para  traducirlo.`
      );
    }

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(textToTranslate)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Error de traducción");
      const data = await res.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((item: any) => item[0]).join("")
        : "";

      if (!translated) throw new Error("Sin resultado");

      return melody.reply(
        `ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ *Traducción (${lang.toUpperCase()}):*\n> ${translated}`
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No pude traducir el texto.`
      );
    }
  }
};
