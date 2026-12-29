import { db } from "#db";

const DEFAULT_LIMIT = 3;
let colReady = false;

function ensureWarnLimitColumn(): void {
  if (colReady) return;
  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    const cols = eng.prepare("PRAGMA table_info(groups)").all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === "warnLimit")) {
      eng.exec("ALTER TABLE groups ADD COLUMN warnLimit INTEGER NOT NULL DEFAULT 3");
    }
  }
  colReady = true;
}

export function getWarnLimit(chat: string): number {
  ensureWarnLimitColumn();
  const eng = (db as any).__engine;
  const row = eng?.prepare("SELECT warnLimit FROM groups WHERE id = ?").get(chat) as { warnLimit?: number } | undefined;
  return typeof row?.warnLimit === "number" ? row.warnLimit : DEFAULT_LIMIT;
}

export function setWarnLimit(chat: string, limit: number): void {
  ensureWarnLimitColumn();
  db.getGroup(chat);
  const eng = (db as any).__engine;
  eng?.prepare("UPDATE groups SET warnLimit = ? WHERE id = ?").run(limit, chat);
}

export default {
  command: ["setwarnlimit", "warnlimit", "limitewarn"],
  description: "Configura el límite de advertencias antes de expulsar a un miembro (0 para desactivar).",
  example: "setwarnlimit 5",
  admin: true,
  async execute(melody: any) {
    const { chat, text, prefix: usedPrefix } = melody;
    if (!chat || !chat.endsWith("@g.us")) {
      return melody.reply("🦢 Este comando solo funciona en grupos.");
    }

    const arg = typeof text === "string" ? text.trim() : "";
    const current = getWarnLimit(chat);
    const estado = current === 0 ? "Desactivado (0)" : `*${current}*`;

    if (!arg) {
      return melody.reply(
        `⌗ 🎀 ׂ̼⃨ ⋮ *LÍMITE DE ADVERTENCIAS*\n\n` +
        `⃞̨࣪▒ 🪞̨ᩧ 𝗔𝖼𝗍𝗎𝖺𝗅 : ${estado}\n` +
        `⃞̨࣪▒ 🩰̨ᩧ 𝗨𝗌𝗈 : *${usedPrefix}setwarnlimit 5*\n` +
        `⃞̨࣪▒ 🫧̨ᩧ 𝗗𝖾𝗌𝖺𝖼𝗍𝗂𝗏𝖺𝗋 : *${usedPrefix}setwarnlimit 0*`
      );
    }

    const num = Number.parseInt(arg, 10);
    if (!Number.isFinite(num) || num < 0 || num > 10) {
      return melody.reply(`🌸 Ingresa un número válido entre *0* y *10*.\n> 🦢 Usa *0* para desactivar la expulsión automática.`);
    }

    setWarnLimit(chat, num);

    if (num === 0) {
      return melody.reply(
        `ᗜᗜ ׂ₎🫧ິㅤ࣭ㅤׄㅤ El límite de advertencias quedó \`𝗗esactivado\`.\n> 🦢 Se seguirán contando las advertencias, pero no se expulsará a nadie.`
      );
    }

    return melody.reply(
      `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ El límite de advertencias ahora es de \`${num}\`.\n> 🦢 Quien llegue a *${num}/${num}* será expulsado.`
    );
  }
};
