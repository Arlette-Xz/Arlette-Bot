export default {
  command: ["p", "ping"],
  description: "Muestra la velocidad de respuesta del bot",
  example: "ping",
  async execute(melody) {
    const start = performance.now();

    const sent = await melody.client.sendMessage(
      melody.chat,
      { text: "◈ ..." },
      { quoted: melody.msg }
    );

    const ms = Math.max(1, Math.round(performance.now() - start));

    if (sent?.key) {
      await melody.client.sendMessage(melody.chat, {
        text: `◈ *Pong:* ${ms} ms`,
        edit: sent.key
      });
    }
  }
};
