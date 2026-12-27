import { normalizeNumber } from "#helper";
import { getPrincipalBot, getRegisteredBot, setGroupPrimaryBot } from "#subbots";

export default {
  command: ["setprimary", "primarybot"],
  description: "Elige qué bot responde en este grupo.",
  example: "setprimary principal",
  admin: true,
  async execute(ctx: any) {
    if (!ctx.chat.endsWith("@g.us")) {
      return ctx.reply("🎀 Este comando solo funciona en grupos.");
    }

    const requested = String(ctx.args[0] || "").trim().toLowerCase();
    if (!requested) {
      return ctx.reply(`🎀 Indica el número del bot o *principal*.\n> Ejemplo: *${ctx.prefix}setprimary 521234567890*`);
    }

    const bot =
      requested === "principal"
        ? getPrincipalBot()
        : getRegisteredBot(normalizeNumber(requested));
    if (!bot) {
      return ctx.reply("🎀 No encontré ese bot. Usa *.bots* para ver los registrados.");
    }

    try {
      setGroupPrimaryBot(ctx.chat, bot.number);
      return ctx.reply(
        `🌸 Ahora *${bot.type === "principal" ? "el bot principal" : `el subbot ${bot.number}`}* responderá en este grupo.\n` +
        "> Solo un bot responderá por grupo; si se desconecta, otro disponible tomará el relevo."
      );
    } catch (error) {
      return ctx.reply(`🎀 ${error instanceof Error ? error.message : "No pude cambiar el bot principal del grupo."}`);
    }
  }
};
