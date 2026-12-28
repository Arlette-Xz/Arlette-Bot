export default {
  command: ["promote", "daradmin", "promover"],
  description: "Asciende a un miembro a administrador del grupo.",
  example: "promote @usuario",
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
        `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  que  deseas  promover.`
      );
    }

    const participant = groupMetadata?.participants?.find(
      (p: any) => p.id === target || p.jid === target
    );

    if (participant?.admin === "admin" || participant?.admin === "superadmin") {
      return melody.reply(
        `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ El usuario ya es administrador.`
      );
    }

    await sock.groupParticipantsUpdate(chat, [target], "promote");
    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Se le dio admin con éxito a @${target.split("@")[0]}.`,
        mentions: [target]
      },
      { quoted: msg }
    );
  }
};
