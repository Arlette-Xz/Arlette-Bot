import { db } from "#db";

export default {
  command: ["unmute", "desilenciar"],
  description: "Quita el silencio a un miembro del grupo.",
  example: "unmute @usuario",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;

    if (!target) {
      return melody.reply(`ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  que  deseas  desilenciar.`);
    }

    const targetClean = target.split(":")[0];
    const anyDb = db as any;
    const set = anyDb.muted?.get(chat) as Set<string> | undefined;

    if (!set || (!set.has(target) && !set.has(targetClean))) {
      return melody.reply(`🦢 Ese usuario no está silenciado.`);
    }

    set.delete(target);
    set.delete(targetClean);
    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Se \`𝗗esilenció\` a @${target.split("@")[0]}.`,
        mentions: [target]
      },
      { quoted: msg }
    );
  }
};
