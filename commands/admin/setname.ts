export default {
  command: ["setname", "nombre"],
  description: "Cambia el nombre del grupo.",
  example: "setname Arlette",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, text } = melody;
    const name = (text || "").trim();
    if (!name) return melody.reply(`🎀 \`𝗘scribe\` el nuevo nombre.`);

    try {
      await sock.groupUpdateSubject(chat, name);
      return melody.reply(`🎀 Nombre cambiado a *${name}*.`);
    } catch {
      return melody.reply(`🎀 No pude cambiar el nombre.`);
    }
  }
};
