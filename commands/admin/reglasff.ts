import type { Command } from "#context";
import { db } from "#db";
const command: Command = {
  command: ["reglasff", "reglas"],
  description: "Muestra las reglas de Free Fire configuradas para este grupo.",
  async execute(ctx) {
    const rules = db.getGroupFeature<{ text?: string; image?: string }>(ctx.chat, "freefire_rules") || {};
    const text = rules.text?.trim() || `ᗜᗜ ׂ₎🎮ິㅤ࣭ㅤׄㅤ 𝗥𝗲𝗴𝗹𝗮𝘀 𝗙𝗿𝗲𝗲 𝗙𝗶𝗿𝗲\n\n> 🩰 Respetar alineaciones y horarios acordados.\n> 🦢 Si confirmas y no te presentas, puede haber sanción.\n> 🪞 Mantener el respeto entre compañeros.\n> 🫧 Prohibido usar macros, paneles o hacks.\n> 🎀 Reglas de armas y objetos se acuerdan antes de iniciar.\n\n> Admins pueden personalizarlas con *${ctx.prefix}setreglasff*.`;
    if (rules.image) return ctx.client.sendMessage(ctx.chat, { image: Buffer.from(rules.image, "base64"), caption: text }, { quoted: ctx.msg }).then(() => undefined);
    await ctx.reply(text);
  }
}; export default command;
