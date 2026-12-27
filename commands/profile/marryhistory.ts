import { db } from "#db";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const EMPTY_PHRASES = [
  "Ni una boda en el historial, puro silencio en el registro civil.",
  "Más libre que el Wi-Fi del parque, cero anillos registrados.",
  "El archivo de matrimonios está más limpio que pantalla nueva."
];

const CURRENT_PHRASES = [
  "Aguantándose las manías todavía.",
  "Sobreviviendo al drama sin pedir divorcio aún.",
  "Por ahora no se han bloqueado de WhatsApp.",
  "Sigue firme el contrato, aunque sin garantía."
];

const DIVORCE_PHRASES = [
  "Con 3 órdenes de alejamiento y discutiendo la custodia del bot.",
  "Se quedaron peleando por quién se quedaba con los stickers.",
  "División de bienes: un sticker de gato y tres deudas en Sweets.",
  "Se prometieron amor eterno y duraron menos que batería al 5%.",
  "Firmaron el divorcio más rápido de lo que contestan un mensaje.",
  "Ya ni se miran en el grupo, pero ahí quedó la evidencia."
];

const SAME_DAY_DIVORCE_PHRASES = [
  "Ni alcanzó a enfriarse el pastel de bodas.",
  "Récord mundial en speedrun de matrimonio.",
  "Lo que duró el gusto: menos de un día."
];

const REMARRIED_ACTIVE_PHRASES = [
  "Volvieron los mensos, nadie aprende.",
  "Segunda temporada (y probablemente peor que la primera).",
  "Recayeron otra vez en el mismo error, clásico.",
  "Tropiezo número {n} con la misma piedra."
];

const REMARRIED_DIVORCED_PHRASES = [
  "Volvieron, se juraron que ahora sí y volvieron a terminar.",
  "Ni con segunda oportunidad lograron ponerse de acuerdo.",
  "Más vueltas que una rotonda y terminaron igual."
];

const MANY_MARRIAGES_FOOTERS = [
  "El registro civil ya tiene tu foto en la pared como cliente frecuente.",
  "Deberían darte tarjeta de puntos por cada boda.",
  "A este ritmo ya llevas más bodas que el capítulo final de una novela."
];

export default {
  command: ["marryhistory", "historialmarry", "exes", "matrimonios"],
  description: "Muestra el historial de casamientos con nombres, fechas y frases divertidas.",
  example: "marryhistory @usuario",
  async execute(ctx: Context) {
    const { client: sock, chat, msg } = ctx;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const mentionedJid = contextInfo?.mentionedJid?.[0];
    const quotedSender = contextInfo?.participant;
    const argument = ctx.args?.[0];

    let targetCandidate = mentionedJid || quotedSender || null;
    if (!targetCandidate && argument && !argument.startsWith("@")) {
      const number = normalizeNumber(argument);
      if (number) targetCandidate = `${number}@s.whatsapp.net`;
    }

    if (!targetCandidate) {
      targetCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    }

    const resolved = await UserJid(sock, chat, targetCandidate);
    const candidateIsLid = isLidUser(targetCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(targetCandidate));

    const userId = resolvedPnIsKnown ? resolved.pn : resolved.lid || targetCandidate;

    const user = db.getUser(userId);
    const history = db.getMarriageHistory(userId);

    if (!history.length) {
      return ctx.reply(
        `   ⌗ 📜 ׂ̼⃨ ⋮ *HISTORIAL DE CASAMIENTOS*\n\n` +
        `🎀 *${user.pushName}* no tiene casamientos registrados.\n` +
        `> ${pick(EMPTY_PHRASES)}`
      );
    }

    const partnerCounts = new Map<string, number>();
    for (const item of history) {
      partnerCounts.set(item.partnerId, (partnerCounts.get(item.partnerId) || 0) + 1);
    }

    const seenCounts = new Map<string, number>();
    const chronological = [...history].reverse();
    const attemptByIndex = new Map<number, number>();
    chronological.forEach((item, idx) => {
      const next = (seenCounts.get(item.partnerId) || 0) + 1;
      seenCounts.set(item.partnerId, next);
      attemptByIndex.set(history.length - 1 - idx, next);
    });

    const lines = history.map((item, i) => {
      const start = formatDate(item.marriedAt);
      const isDivorced = Boolean(item.divorcedAt);
      const attempt = attemptByIndex.get(i) || 1;
      const isRemarried = attempt > 1;
      const sameDay = isDivorced && item.divorcedAt - item.marriedAt < 24 * 60 * 60 * 1000;

      const status = isDivorced
        ? `Divorcio: *${formatDate(item.divorcedAt)}*`
        : "Estado: *Casados actualmente*";

      let phrase = "";
      if (isRemarried && !isDivorced) {
        phrase = pick(REMARRIED_ACTIVE_PHRASES).replace("{n}", String(attempt));
      } else if (isRemarried && isDivorced) {
        phrase = pick(REMARRIED_DIVORCED_PHRASES);
      } else if (sameDay) {
        phrase = pick(SAME_DAY_DIVORCE_PHRASES);
      } else if (isDivorced) {
        phrase = pick(DIVORCE_PHRASES);
      } else {
        phrase = pick(CURRENT_PHRASES);
      }

      return (
        `${i + 1}. 💍 *${item.partnerName}*\n` +
        `> 📅 Boda: *${start}* | ${status}\n` +
        `> 💬 _${phrase}_`
      );
    });

    const footer =
      history.length >= 3
        ? `\n\n> 🎭 ${pick(MANY_MARRIAGES_FOOTERS)}`
        : "";

    const text =
      `   ⌗ 📜 ׂ̼⃨ ⋮ *HISTORIAL DE CASAMIENTOS*\n` +
      `   ⌗ 🌸 ׂ̼⃨ ⋮ *${user.pushName}*\n\n` +
      `${lines.join("\n\n")}${footer}`;

    return sock.sendMessage(chat, { text }, { quoted: msg });
  }
};
