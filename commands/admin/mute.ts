import { db } from "#db";

export default {
  command: ["mute", "silenciar"],
  description: "Silencia a un miembro del grupo borrando sus mensajes.",
  example: "mute @usuario",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg, groupMetadata } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;

    if (!target) {
      return melody.reply(`ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  que  deseas  silenciar.`);
    }

    const botId = sock?.user?.id?.split(":")[0] + "@s.whatsapp.net";
    const botLid = sock?.user?.lid?.split(":")[0] + "@lid";
    const targetClean = target.split(":")[0];

    if (targetClean === botId || targetClean === botLid || target === sock?.user?.id) {
      return melody.reply(`🦢 No puedo silenciarme.`);
    }

    const participant = groupMetadata?.participants?.find(
      (p: any) => p.id === target || p.jid === target || p.lid === target
    );
    if (participant?.admin === "superadmin" || participant?.admin === "admin") {
      return melody.reply(`🦢 No puedo silenciar a un administrador.`);
    }

    const anyDb = db as any;
    if (!anyDb.muted) anyDb.muted = new Map<string, Set<string>>();
    if (!anyDb.muted.has(chat)) anyDb.muted.set(chat, new Set<string>());
    const set = anyDb.muted.get(chat) as Set<string>;

    if (set.has(target) || set.has(targetClean)) {
      return melody.reply(`🦢 Ese usuario ya está silenciado.`);
    }

    set.add(target);
    set.add(targetClean);
    await sock.sendMessage(
      chat,
      {
        text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Se \`𝗦ilenció\` a @${target.split("@")[0]}.\n> 🦢 Sus mensajes serán eliminados.`,
        mentions: [target]
      },
      { quoted: msg }
    );
  }
};
