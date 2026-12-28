export default {
  command: ["qr", "qrcode"],
  description: "Genera un código QR a partir de un texto o enlace.",
  example: "qr https://github.com/Arlette-Xz/Arlette-Bot",
  async execute(melody: any) {
    const { client: sock, chat, msg, text } = melody;

    const input = (text || "").trim();
    if (!input) {
      return melody.reply(
        `ᗜᗜ ׂ₎🦢ິㅤ࣭ㅤׄㅤ \`𝗘scribe\`  un  texto  o  enlace  para  generar  el  código  QR.`
      );
    }

    try {
      const url = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(input)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Error al generar QR");
      const buffer = Buffer.from(await res.arrayBuffer());

      await sock.sendMessage(
        chat,
        {
          image: buffer,
          caption: `ᗜᗜ ׂ₎🦢ິㅤ࣭ㅤׄㅤ Código QR generado para: *${input}*`
        },
        { quoted: msg }
      );
    } catch {
      return melody.reply(
        `ᗜᗜ ׂ₎🦢ິㅤ࣭ㅤׄㅤ No pude generar el código QR en este momento.`
      );
    }
  }
};
