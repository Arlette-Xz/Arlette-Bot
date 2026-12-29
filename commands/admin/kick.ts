export default {
  command: ["kick", "ban", "expulsar"],
  description: "Expulsa a un miembro del grupo.",
  example: "kick @usuario",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg, groupMetadata } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;

    if (!target) return melody.reply(`🦢 \`𝗠enciona\` o responde al usuario.`);

    const botId = sock?.user?.id?.split(":")[0] + "@s.whatsapp.net";
    const botLid = sock?.user?.lid?.split(":")[0] + "@lid";
    const targetNum = target.split(":")[0];

    if (targetNum === botId || targetNum === botLid || target === sock?.user?.id) {
      return melody.reply(`🦢 No puedo expulsarme.`);
    }

    const participant = groupMetadata?.participants?.find((p: any) => p.id === target || p.jid === target);
    if (participant?.admin === "superadmin") {
      return melody.reply(`🦢 No puedo expulsar al creador.`);
    }

    await sock.groupParticipantsUpdate(chat, [target], "remove");
    await sock.sendMessage(chat, { text: `🦢 Se expulsó a @${target.split("@")[0]}.`, mentions: [target] }, { quoted: msg });
  }
};
