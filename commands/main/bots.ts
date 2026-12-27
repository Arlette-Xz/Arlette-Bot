import { listRegisteredBots } from "#subbots";

export default {
  command: ["bots", "subbots"],
  description: "Muestra los bots vinculados y su estado.",
  example: "bots",
  async execute(ctx: any) {
    const bots = listRegisteredBots();
    if (!bots.length) {
      return ctx.reply(`🎀 No hay bots registrados. Usa *${ctx.prefix}code* para vincular un subbot.`);
    }

    const labels: Record<string, string> = {
      online: "🟢 En línea",
      connecting: "🟡 Conectando",
      pairing: "🟠 Esperando vinculación",
      offline: "🔴 Desconectado",
      logged_out: "⚫ Sesión cerrada"
    };
    const lines = bots.map(
      (bot) => `• *${bot.type === "principal" ? "Principal" : "Subbot"}* · \`${bot.number}\` · ${labels[bot.status] || bot.status}`
    );

    return ctx.reply(
      `╭─「 *BOTS DE ARLETTE* 」\n` +
      `${lines.join("\n")}\n` +
      `╰─ Usa *${ctx.prefix}setprimary <número|principal>* en un grupo para elegir quién responde.`
    );
  }
};
