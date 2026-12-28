export default {
  command: ["demote", "quitaradmin", "degradar"],
  description: "Quita el rango de administrador a un miembro del grupo.",
  example: "demote @usuario",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg, groupMetadata } = melody;

    const contextInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const mentioned = contextInfo?.mentionedJid?.[0];
    const quoted = contextInfo?.participant;
    const target = mentioned || quoted;

    if (!target) {
      return melody.reply(
        `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  que  deseas  degradar.`
      );
    }

    const participant = groupMetadata?.participants?.find(
      (p: any) => p.id === target || p.jid === target
    );

    if (participant?.admin === "superadmin") {
      return melody.reply(
        `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗡o puedo\`  quitarle  el  admin  al  creador  del  grupo.`
      );
    }

    if (!participant?.admin) {
      return melody.reply(
        `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗘l usuario\`  no  es  administrador.`
      );
    }

    await sock.groupParticipantsUpdate(chat, [target], "demote");
    await sock.sendMessage(chat, {
      react: { text: "✅", key: msg.key }
    });
  }
};
