import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { normalizeNumber } from "#helper";

export type BotType = "principal" | "subbot";
export type BotStatus = "pairing" | "connecting" | "online" | "offline" | "logged_out";

export interface RegisteredBot {
  number: string;
  type: BotType;
  status: BotStatus;
  addedAt: number;
}

const DATA_DIR = path.join(process.cwd(), "database");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, "subbots.db"));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS bots (
    number TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('principal', 'subbot')),
    status TEXT NOT NULL,
    addedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS group_primary (
    groupId TEXT PRIMARY KEY,
    botNumber TEXT
  );
`);

const getBotStmt = db.prepare("SELECT number, type, status, addedAt FROM bots WHERE number = ?");
const listBotsStmt = db.prepare(
  "SELECT number, type, status, addedAt FROM bots ORDER BY CASE type WHEN 'principal' THEN 0 ELSE 1 END, addedAt"
);
const updateStatusStmt = db.prepare("UPDATE bots SET status = ? WHERE number = ?");
const upsertBotStmt = db.prepare(`
  INSERT INTO bots (number, type, status, addedAt) VALUES (?, ?, ?, ?)
  ON CONFLICT(number) DO UPDATE SET type = excluded.type, status = excluded.status
`);
const getGroupPrimaryStmt = db.prepare("SELECT botNumber FROM group_primary WHERE groupId = ?");
const setGroupPrimaryStmt = db.prepare(`
  INSERT INTO group_primary (groupId, botNumber) VALUES (?, ?)
  ON CONFLICT(groupId) DO UPDATE SET botNumber = excluded.botNumber
`);
const groupsForBotStmt = db.prepare("SELECT groupId FROM group_primary WHERE botNumber = ?");
const incomingMessageReceivers = new Map<
  string,
  {
    numbers: Set<string>;
    resolve: (number: string | null) => void;
    result: Promise<string | null>;
  }
>();

function cleanPhone(input: string): string {
  return normalizeNumber(input);
}

function getSocketNumber(socket: { user?: { id?: string | null; phoneNumber?: string | null } }): string {
  return normalizeNumber(socket.user?.phoneNumber || socket.user?.id || "");
}

function mapBot(row: any): RegisteredBot {
  return {
    number: String(row.number),
    type: row.type === "principal" ? "principal" : "subbot",
    status: row.status as BotStatus,
    addedAt: Number(row.addedAt)
  };
}

function activeBots(): RegisteredBot[] {
  return (listBotsStmt.all() as any[]).map(mapBot).filter((bot) => bot.status === "online");
}

function randomOnlineBot(exclude = ""): string | null {
  const candidates = activeBots().filter((bot) => bot.number !== exclude);
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)].number;
}

export function getSubbotAuthPath(number: string): string {
  const phone = cleanPhone(number);
  if (!phone) throw new Error("Número inválido para la sesión del subbot.");
  return path.join(DATA_DIR, phone, "auth.db");
}

export function getRegisteredBot(number: string): RegisteredBot | null {
  const phone = cleanPhone(number);
  const row = phone ? getBotStmt.get(phone) : undefined;
  return row ? mapBot(row) : null;
}

export function getPrincipalBot(): RegisteredBot | null {
  return listRegisteredBots().find((bot) => bot.type === "principal") || null;
}

export function listRegisteredBots(): RegisteredBot[] {
  return (listBotsStmt.all() as any[]).map(mapBot);
}

export function registerBot(number: string, type: BotType, status: BotStatus): RegisteredBot {
  const phone = cleanPhone(number);
  if (!phone) throw new Error("Número de teléfono inválido.");
  const existing = getRegisteredBot(phone);
  upsertBotStmt.run(phone, type, status, existing?.addedAt || Date.now());
  return getRegisteredBot(phone)!;
}

export function setBotStatus(number: string, status: BotStatus): void {
  const phone = cleanPhone(number);
  if (!phone) return;
  updateStatusStmt.run(status, phone);

  if (status !== "online") {
    const groups = groupsForBotStmt.all(phone) as Array<{ groupId: string }>;
    const fallback = randomOnlineBot(phone);
    for (const group of groups) {
      setGroupPrimaryStmt.run(group.groupId, fallback);
    }
  }
}

export function getPrimaryBotNumber(groupId: string): string | null {
  const configured = getGroupPrimaryStmt.get(groupId) as { botNumber?: string | null } | undefined;
  if (configured?.botNumber) {
    const bot = getRegisteredBot(configured.botNumber);
    if (bot?.status === "online") return bot.number;
  }

  const selected = randomOnlineBot();
  setGroupPrimaryStmt.run(groupId, selected);
  return selected;
}

export async function isPrimaryForIncomingMessage(
  socket: { user?: { id?: string | null; phoneNumber?: string | null } },
  groupId: string,
  messageId: string
): Promise<boolean> {
  const number = getSocketNumber(socket);
  const bot = number ? getRegisteredBot(number) : null;
  if (!bot || bot.status !== "online") return false;

  const eventKey = `${groupId}:${messageId}`;
  let event = incomingMessageReceivers.get(eventKey);
  if (!event) {
    let resolve!: (number: string | null) => void;
    const result = new Promise<string | null>((done) => {
      resolve = done;
    });
    const created = {
      numbers: new Set<string>(),
      resolve,
      result
    };
    event = created;
    incomingMessageReceivers.set(eventKey, event);
    setTimeout(() => {
      const receivers = [...created.numbers].filter(
        (number) => getRegisteredBot(number)?.status === "online"
      );
      const configured = getGroupPrimaryStmt.get(groupId) as { botNumber?: string | null } | undefined;
      const configuredBot = configured?.botNumber ? getRegisteredBot(configured.botNumber) : null;
      const selected =
        configuredBot?.status === "online" && receivers.includes(configuredBot.number)
          ? configuredBot.number
          : receivers.length
            ? receivers[Math.floor(Math.random() * receivers.length)]
            : null;

      setGroupPrimaryStmt.run(groupId, selected);
      incomingMessageReceivers.delete(eventKey);
      created.resolve(selected);
    }, 150);
  }

  event.numbers.add(number);
  return (await event.result) === number;
}

export function setGroupPrimaryBot(groupId: string, number: string): RegisteredBot {
  const phone = cleanPhone(number);
  const bot = getRegisteredBot(phone);
  if (!bot) throw new Error("Ese número no está registrado como bot.");
  if (bot.status !== "online") throw new Error("Ese bot no está conectado.");
  setGroupPrimaryStmt.run(groupId, phone);
  return bot;
}

export function isPrimarySocketForGroup(
  socket: { user?: { id?: string | null; phoneNumber?: string | null } },
  groupId: string
): boolean {
  const socketNumber = getSocketNumber(socket);
  return Boolean(socketNumber && socketNumber === getPrimaryBotNumber(groupId));
}
