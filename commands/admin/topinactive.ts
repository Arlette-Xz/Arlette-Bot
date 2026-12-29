import type { Command } from "#context";
import { db } from "#db";

const command: Command = {
  command: ["topinactive", "topinactivos", "topinactiveusers"],
  description: "Muestra a los miembros con más tiempo sin actividad registrada.",
  example: "topinactive 30 1",
  async execute(ctx) {
    const parsedDays = Number.parseInt(ctx.args[0] || "30", 10);
    const days = Number.isFinite(parsedDays) && parsedDays > 0 ? Math.min(parsedDays, 3650) : 30;
    const parsedPage = Number.parseInt(ctx.args[1] || "1", 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    let metadata = ctx.groupMetadata;
    if (!metadata?.participants?.length) {
      try {
        metadata = await ctx.client.groupMetadata(ctx.chat);
      } catch {
        metadata = undefined as any;
      }
    }
    const participants = (metadata?.participants || []).flatMap((member: any) =>
      [member.id, member.jid, member.lid, member.phoneNumber]
        .filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
        .map((id: string) => id.includes("@") ? id : `${id.replace(/\D/g, "")}@s.whatsapp.net`)
    );
    if (!participants.length) return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No pude obtener la lista actual de miembros del grupo.");
    const ranking = db.getInactiveMembers(ctx.chat, participants, days);
    if (!ranking.length) return ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ No hay miembros sin actividad registrada durante *${days} días*.`);
    const perPage = 10;
    const pages = Math.ceil(ranking.length / perPage);
    if (page > pages) return ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Esa página no existe; hay *${pages}* páginas.`);
    const start = (page - 1) * perPage;
    const rows = ranking.slice(start, start + perPage);
    const mentions = rows.map((row) => row.userId);
    const lines = rows.map((row, index) => {
      const last = row.lastSeen ? new Date(row.lastSeen).toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "medium", timeStyle: "short" }) : "sin actividad registrada";
      return `> ${start + index + 1}. @${row.userId.split("@")[0]}\n> 🫧 Última actividad: *${last}* · Mensajes registrados: *${row.messages.toLocaleString()}*`;
    });
    await ctx.client.sendMessage(ctx.chat, {
      text: `ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ 𝗧𝗼𝗽 𝗱𝗲 𝗶𝗻𝗮𝗰𝘁𝗶𝘃𝗼𝘀\n> 🦢 Sin actividad en los últimos *${days} días*\n> 📄 Página *${page}* de *${pages}*\n\n${lines.join("\n\n")}\n\n> Siguiente: *${ctx.prefix}topinactive ${days} ${Math.min(page + 1, pages)}*`,
      mentions
    }, { quoted: ctx.msg });
  }
};
export default command;
