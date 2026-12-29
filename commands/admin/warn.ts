import { db } from "#db";
import { resolveParticipantTag } from "#alerts";

function getWarnLimit(chat: string): number {
  const eng = (db as any).__engine;
  try {
    const row = eng?.prepare("SELECT warnLimit FROM groups WHERE id = ?").get(chat) as { warnLimit?: number } | undefined;
    return typeof row?.warnLimit === "number" ? row.warnLimit : 3;
  } catch {
    return 3;
  }
}

export default {
  command: ["warn", "advertir", "advertencia"],
  description: "Advierte a un miembro del grupo. Al llegar al límite es expulsado.",
  example: "warn @usuario spam",
  admin: true,
  botadm: true,
  async execute(melody: any) {
    const { client: sock, chat, msg, groupMetadata, text } = melody;
    const ctx = msg?.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;

    if (!target) {
      return melody.reply(`ᗜᗜ ׂ₎🩰ິㅤ࣭ㅤׄㅤ \`𝗠enciona\`  o  responde  al  mensaje  del  usuario  que  deseas  advertir.`);
    }

    const botId = sock?.user?.id?.split(":")[0] + "@s.whatsapp.net";
    const botLid = sock?.user?.lid?.split(":")[0] + "@lid";
    const targetClean = target.split(":")[0];

    if (targetClean === botId || targetClean === botLid || target === sock?.user?.id) {
      return melody.reply(`🦢 No puedo advertirme a mí misma.`);
    }

    const participant = groupMetadata?.participants?.find(
      (p: any) => p.id === target || p.jid === target || p.lid === target
    );
    if (participant?.admin === "superadmin") {
      return melody.reply(`🦢 No puedo advertir al creador del grupo.`);
    }

    const maxWarns = getWarnLimit(chat);
    const { jid, tag } = await resolveParticipantTag(sock, chat, target);
    const rawActor = msg?.key?.participant || melody.senderJid;
    const actor = await resolveParticipantTag(sock, chat, rawActor);

    const reason = (text || "").replace(/@\S+/g, "").trim() || "Sin motivo especificado";
    const userKey = jid || targetClean;
    const { warns } = db.addWarn(chat, userKey, reason, actor.tag, actor.jid);

    if (maxWarns > 0 && warns >= maxWarns) {
      db.clearWarns(chat, userKey);
      await sock.sendMessage(
        chat,
        {
          text:
            `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ ${tag} alcanzó el límite de \`${maxWarns}/${maxWarns}\` advertencias.\n` +
            `> 🦢 Último motivo: ${reason}\n` +
            `> 🪞 Acción: Expulsado del grupo.`,
          mentions: jid ? [jid] : [target]
        },
        { quoted: msg }
      );
      await sock.groupParticipantsUpdate(chat, [target], "remove").catch(() => null);
      return;
    }

    const countText = maxWarns > 0 ? `*${warns}/${maxWarns}*` : `*${warns}*`;
    await sock.sendMessage(
      chat,
      {
        text:
          `ᗜᗜ ׂ₎🌸ິㅤ࣭ㅤׄㅤ Se \`𝗔dvirtió\` a ${tag} (${countText}).\n` +
          `> 🦢 Motivo: ${reason}`,
        mentions: jid ? [jid] : [target]
      },
      { quoted: msg }
    );
  }
};
