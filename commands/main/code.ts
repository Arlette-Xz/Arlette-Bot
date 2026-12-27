import { normalizeNumber } from "#helper";
import { startSubbot } from "#subbots-runtime";
import { getRegisteredBot } from "#subbots";

export default {
  command: ["code"],
  description: "Vincula tu número como un subbot de Arlette.",
  example: "code",
  async execute(ctx: any) {
    const rawKey = ctx.msg.key as any;
    const participant = String(rawKey.participant || ctx.senderJid || "");
    const participantAlt = String(rawKey.participantAlt || "");
    const isLidRequester = participant.endsWith("@lid");
    const manualNumber = String(ctx.args[0] || "");

    if (isLidRequester && !manualNumber) {
      return ctx.reply(
        "🎀 WhatsApp ocultó tu número con un identificador LID. Vuelve a escribir el comando con tu número completo, incluyendo el código de país.\n" +
        `> Ejemplo: *${ctx.prefix}code 521234567890*`
      );
    }

    if (!isLidRequester && manualNumber) {
      return ctx.reply("🎀 No necesito un número manual: el comando vincula el número desde el que lo estás pidiendo.");
    }

    const number = normalizeNumber(isLidRequester ? manualNumber : ctx.senderJid);
    if (number.length < 8 || number.length > 15) {
      return ctx.reply("🎀 No pude reconocer un número válido. Incluye el código de país y vuelve a intentarlo.");
    }

    const existing = getRegisteredBot(number);
    if (existing?.type === "principal") {
      return ctx.reply("🎀 Ese número ya está registrado como bot principal.");
    }

    const requesterJid =
      participantAlt.endsWith("@s.whatsapp.net")
        ? participantAlt
        : participant || ctx.senderJid;

    try {
      const result = await startSubbot(
        number,
        async (code) => {
          await ctx.client.sendMessage(requesterJid, {
            text:
              `🔐 *Código de vinculación de Arlette-Bot*\n\n` +
              `Número: \`${number}\`\n` +
              `Código: *${code}*\n\n` +
              "En WhatsApp abre *Dispositivos vinculados → Vincular dispositivo → Vincular con número de teléfono*."
          });
        },
        async () => {
          await ctx.reply("🎀 No pude enviar el código por privado. Confirma que tienes un chat abierto con el bot y vuelve a intentarlo.");
        }
      );

      if (result === "already-running") {
        return ctx.reply("🎀 Ese número ya está vinculado o en proceso de conexión.");
      }
      return ctx.reply("🌸 Estoy preparando el código de vinculación; te lo enviaré por privado en cuanto WhatsApp lo genere.");
    } catch (error) {
      console.error("Error al iniciar subbot:", error);
      return ctx.reply("🎀 No pude iniciar el subbot. Revisa el número e inténtalo de nuevo.");
    }
  }
};
