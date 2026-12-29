export default {
  command: ["canal", "channel"],
  description: "Muestra el enlace al canal oficial.",
  example: "canal",
  async execute(melody: any) {
    return melody.reply(
      `🌙 \`𝗖anal Oficial:\` ✰ Midnight - Official Channel\nhttps://whatsapp.com/channel/0029VbBj5it3LdQMIxu7zP1l`
    );
  }
};
