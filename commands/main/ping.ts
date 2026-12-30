export default {
  command: ["p", "ping"],
  description: "Muestra la velocidad de respuesta del bot",
  example: "ping",
  async execute(melody: any) {
    const start = performance.now();

    const sent = await melody.client.sendMessage(
      melody.chat,
      { text: `ᗜᗜ ׂ₎🏓ິㅤ࣭ㅤׄㅤ \`𝗖alculando...\`` },
      { quoted: melody.msg }
    );

    const ms = Math.max(1, Math.round(performance.now() - start));

    if (sent?.key) {
      await melody.client.sendMessage(melody.chat, {
        text: `> ㅤׅㅤ 𓍼ㅤׄㅤ☁️ㅤ۪ㅤ੭ *𝗣𝗼𝗻𝗴*\n\n ݃ㅤ읬ㅤׅㅤ🌸ึ̫ㅤׁ   𝗩𝗲𝗹𝗼𝗰𝗶𝗱𝗮𝗱: \`${ms} ms\``,
        edit: sent.key
      });
    }
  }
};
