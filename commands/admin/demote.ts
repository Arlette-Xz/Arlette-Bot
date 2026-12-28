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
        `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  que  deseas  degradar.`
      );
    }

    const botNumber = sock?.user?.id ? sock.user.id.split(":")[0] + "@s.whatsapp.net" : "";
    const botLid = sock?.user?.lid ? sock.user.lid.split(":")[0] + "@lid" : "";
    const targetNumber = target.split(":")[0];

    if (targetNumber === botNumber || targetNumber === botLid || target === sock?.user?.id || target === sock?.user?.lid) {
      return melody.reply(
        `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ No me puedo quitar el admin a mí mismo.`
      );
    }

    const participant = groupMetadata?.participants?.find(
      (p: any) => p.id === target || p.jid === target
    );

    if (participant?.admin === "superadmin") {
      return melody.reply(
        `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ No puedo quitarle el admin al creador del grupo.`
      );
    }

    if (!participant?.admin) {
      return melody.reply(
        `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ El usuario no es administrador.`
      );
    }

    await sock.groupParticipantsUpdate(chat, [target], "demote");
    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Se le quitó el admin con éxito a @${target.split("@")[0]}.`,
        mentions: [target]
      },
      { quoted: msg }
    );
  }
};
