import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { db } from "#db";

const MONTHS: Record<string, { num: number; name: string; days: number }> = {
  enero: { num: 1, name: "enero", days: 31 },
  ene: { num: 1, name: "enero", days: 31 },
  jan: { num: 1, name: "enero", days: 31 },
  january: { num: 1, name: "enero", days: 31 },
  febrero: { num: 2, name: "febrero", days: 29 },
  feb: { num: 2, name: "febrero", days: 29 },
  february: { num: 2, name: "febrero", days: 29 },
  marzo: { num: 3, name: "marzo", days: 31 },
  mar: { num: 3, name: "marzo", days: 31 },
  march: { num: 3, name: "marzo", days: 31 },
  abril: { num: 4, name: "abril", days: 30 },
  abr: { num: 4, name: "abril", days: 30 },
  apr: { num: 4, name: "abril", days: 30 },
  april: { num: 4, name: "abril", days: 30 },
  mayo: { num: 5, name: "mayo", days: 31 },
  may: { num: 5, name: "mayo", days: 31 },
  junio: { num: 6, name: "junio", days: 30 },
  jun: { num: 6, name: "junio", days: 30 },
  june: { num: 6, name: "junio", days: 30 },
  julio: { num: 7, name: "julio", days: 31 },
  jul: { num: 7, name: "julio", days: 31 },
  july: { num: 7, name: "julio", days: 31 },
  agosto: { num: 8, name: "agosto", days: 31 },
  ago: { num: 8, name: "agosto", days: 31 },
  aug: { num: 8, name: "agosto", days: 31 },
  august: { num: 8, name: "agosto", days: 31 },
  septiembre: { num: 9, name: "septiembre", days: 30 },
  sep: { num: 9, name: "septiembre", days: 30 },
  sept: { num: 9, name: "septiembre", days: 30 },
  setiembre: { num: 9, name: "septiembre", days: 30 },
  september: { num: 9, name: "septiembre", days: 30 },
  octubre: { num: 10, name: "octubre", days: 31 },
  oct: { num: 10, name: "octubre", days: 31 },
  october: { num: 10, name: "octubre", days: 31 },
  noviembre: { num: 11, name: "noviembre", days: 30 },
  nov: { num: 11, name: "noviembre", days: 30 },
  november: { num: 11, name: "noviembre", days: 30 },
  diciembre: { num: 12, name: "diciembre", days: 31 },
  dic: { num: 12, name: "diciembre", days: 31 },
  dec: { num: 12, name: "diciembre", days: 31 },
  december: { num: 12, name: "diciembre", days: 31 }
};

const MONTH_BY_NUM: Record<number, { name: string; days: number }> = {
  1: { name: "enero", days: 31 },
  2: { name: "febrero", days: 29 },
  3: { name: "marzo", days: 31 },
  4: { name: "abril", days: 30 },
  5: { name: "mayo", days: 31 },
  6: { name: "junio", days: 30 },
  7: { name: "julio", days: 31 },
  8: { name: "agosto", days: 31 },
  9: { name: "septiembre", days: 30 },
  10: { name: "octubre", days: 31 },
  11: { name: "noviembre", days: 30 },
  12: { name: "diciembre", days: 31 }
};

function parseBirthday(rawInput: string): string | null {
  const input = rawInput.trim().toLowerCase().replace(/\s+/g, " ");
  if (!input) return null;

  const numMatch = input.match(/^(\d{1,2})\s*[\/\-]\s*(\d{1,2})$/);
  if (numMatch) {
    const a = Number(numMatch[1]);
    const b = Number(numMatch[2]);
    let day = 0;
    let month = 0;

    if (a > 12 && b >= 1 && b <= 12) {
      day = a;
      month = b;
    } else if (b > 12 && a >= 1 && a <= 12) {
      day = b;
      month = a;
    } else if (a >= 1 && a <= 12 && b >= 1 && b <= 12) {
      day = a;
      month = b;
    }

    const mInfo = MONTH_BY_NUM[month];
    if (mInfo && day >= 1 && day <= mInfo.days) {
      return `${day} de ${mInfo.name}`;
    }
    return null;
  }

  const dayMonthMatch = input.match(/^(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)$/);
  if (dayMonthMatch) {
    const day = Number(dayMonthMatch[1]);
    const mInfo = MONTHS[dayMonthMatch[2]];
    if (mInfo && day >= 1 && day <= mInfo.days) {
      return `${day} de ${mInfo.name}`;
    }
    return null;
  }

  const monthDayMatch = input.match(/^([a-záéíóú]+)\s+(\d{1,2})$/);
  if (monthDayMatch) {
    const mInfo = MONTHS[monthDayMatch[1]];
    const day = Number(monthDayMatch[2]);
    if (mInfo && day >= 1 && day <= mInfo.days) {
      return `${day} de ${mInfo.name}`;
    }
    return null;
  }

  return null;
}

export default {
  command: ["setbirth", "setbith", "setcumple", "cumple"],
  description: "Establece tu fecha de nacimiento en varios formatos (ej: 15 de octubre o 10/15).",
  example: "setbirth 15 de octubre",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, prefix: usedPrefix, args = [] } = ctx;

    const input = args.join(" ").trim();
    const formatted = parseBirthday(input);

    if (!formatted) {
      return ctx.reply(
        `🎀 Escribe tu fecha de nacimiento en un formato válido.\n` +
        `> Ejemplos:\n` +
        `> • *${usedPrefix}setbirth 15 de octubre*\n` +
        `> • *${usedPrefix}setbirth 10/15*\n` +
        `> • *${usedPrefix}setbirth 15-10*\n` +
        `> • *${usedPrefix}setbirth 15 oct*`
      );
    }

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    db.updateUser(userKey, { birthday: formatted });

    return ctx.reply(`🎂 Tu fecha de nacimiento se ha guardado como: *${formatted}*`);
  }
};
