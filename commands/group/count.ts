import type { Command } from "#context";
import { db } from "#db";

const command: Command = {
  command: ["count", "mensajes", "messages", "msgcount"],
  description: "Consulta cuántos mensajes se han registrado de una persona en este grupo.",
  example: "count @usuario",
  async execute(ctx) {
    const mentioned = (ctx.msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || []) as string[];
    const quoted = (ctx.msg.message?.extendedTextMessage?.contextInfo?.participant || "") as string;
    const target = mentioned[0] || quoted || ctx.senderJid;
    const activity = db.getGroupActivity(ctx.chat, target);
    const last = activity.lastSeen
      ? new Date(activity.lastSeen).toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "medium", timeStyle: "short" })
      : "sin actividad registrada desde que empezó el conteo";
    await ctx.client.sendMessage(ctx.chat, {
      text: `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ 𝗖𝗼𝗻𝘁𝗮𝗱𝗼𝗿 𝗱𝗲 @${target.split("@")[0]}\n\n> 🩰 Mensajes registrados: *${activity.messages.toLocaleString()}*\n> 🫧 Última actividad: *${last}*\n\n> El conteo de Arlette registra actividad desde que esta función está activa; no reconstruye mensajes anteriores.`,
      mentions: [target]
    }, { quoted: ctx.msg });
  }
};
export default command;
