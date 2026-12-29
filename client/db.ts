import fs from "node:fs";
import path from "node:path";
import { BufferJSON, proto } from "baileys";

export interface UserData {
  id: string;
  number: string;
  lid: string;
  pushName: string;
  gender: string;
  description: string;
  birthday: string;
  stickerPack: string;
  stickerAuthor: string;
  marriedTo: string;
  marriedAt: number;
  exp: number;
  level: number;
  commandsUsed: number;
  banned: boolean;
  registeredAt: number;
}

export interface GroupData {
  id: string;
  name: string;
  welcome: boolean;
  bye: boolean;
  antilink: boolean;
  nsfw: boolean;
  avisos: boolean;
  onlyadmin: boolean;
  commandsUsed: number;
  registeredAt: number;
}

export interface MarriageHistoryEntry {
  partnerId: string;
  partnerName: string;
  marriedAt: number;
  divorcedAt: number;
}

export interface GroupActivityEntry {
  groupId: string;
  userId: string;
  messages: number;
  lastSeen: number;
}

export interface AfkEntry {
  reason: string;
  since: number;
  jid: string;
  tag: string;
}

export type WarnReasonEntry =
  | string
  | { reason: string; date: string; by: string; byJid?: string };

const DB_DIR = path.join(process.cwd(), "database");
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
const DATA_DB_PATH = path.join(DB_DIR, "data.db");

let engine: any;

if (typeof (globalThis as any).Bun !== "undefined") {
  const { Database } = await import("bun:sqlite");
  engine = new Database(DATA_DB_PATH);
} else {
  const { DatabaseSync } = await import("node:sqlite");
  engine = new DatabaseSync(DATA_DB_PATH);
}

engine.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA temp_store = MEMORY;
  PRAGMA cache_size = -8000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    number TEXT NOT NULL,
    lid TEXT NOT NULL DEFAULT '',
    pushName TEXT NOT NULL DEFAULT 'Usuario',
    gender TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    birthday TEXT NOT NULL DEFAULT '',
    stickerPack TEXT NOT NULL DEFAULT '',
    stickerAuthor TEXT NOT NULL DEFAULT '',
    marriedTo TEXT NOT NULL DEFAULT '',
    marriedAt INTEGER NOT NULL DEFAULT 0,
    exp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    commandsUsed INTEGER NOT NULL DEFAULT 0,
    banned INTEGER NOT NULL DEFAULT 0,
    registeredAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'Grupo',
    welcome INTEGER NOT NULL DEFAULT 0,
    bye INTEGER NOT NULL DEFAULT 0,
    antilink INTEGER NOT NULL DEFAULT 0,
    nsfw INTEGER NOT NULL DEFAULT 0,
    avisos INTEGER NOT NULL DEFAULT 0,
    onlyadmin INTEGER NOT NULL DEFAULT 0,
    commandsUsed INTEGER NOT NULL DEFAULT 0,
    registeredAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS group_coins (
    groupId TEXT NOT NULL,
    userId TEXT NOT NULL,
    coin INTEGER NOT NULL DEFAULT 100,
    PRIMARY KEY (groupId, userId)
  );

  CREATE TABLE IF NOT EXISTS economy_accounts (
    groupId TEXT NOT NULL,
    userId TEXT NOT NULL,
    bank INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (groupId, userId)
  );

  CREATE TABLE IF NOT EXISTS economy_cooldowns (
    groupId TEXT NOT NULL,
    userId TEXT NOT NULL,
    action TEXT NOT NULL,
    usedAt INTEGER NOT NULL,
    PRIMARY KEY (groupId, userId, action)
  );

  CREATE TABLE IF NOT EXISTS economy_inventory (
    groupId TEXT NOT NULL,
    userId TEXT NOT NULL,
    itemId TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (groupId, userId, itemId)
  );

  CREATE TABLE IF NOT EXISTS group_lottery (
    groupId TEXT PRIMARY KEY,
    pot INTEGER NOT NULL DEFAULT 0,
    tickets TEXT NOT NULL DEFAULT '[]'
  );

  CREATE TABLE IF NOT EXISTS group_activity (
    groupId TEXT NOT NULL,
    userId TEXT NOT NULL,
    messages INTEGER NOT NULL DEFAULT 0,
    lastSeen INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (groupId, userId)
  );

  CREATE TABLE IF NOT EXISTS marriage_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    partnerId TEXT NOT NULL,
    partnerName TEXT NOT NULL,
    marriedAt INTEGER NOT NULL,
    divorcedAt INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS command_stats (
    command TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS user_sticker_packs (
    userId TEXT NOT NULL,
    packKey TEXT NOT NULL,
    name TEXT NOT NULL,
    stickersJson TEXT NOT NULL DEFAULT '[]',
    updatedAt INTEGER NOT NULL,
    PRIMARY KEY (userId, packKey)
  );

  CREATE TABLE IF NOT EXISTS muted_users (
    groupId TEXT NOT NULL,
    userKey TEXT NOT NULL,
    PRIMARY KEY (groupId, userKey)
  );

  CREATE TABLE IF NOT EXISTS afk_users (
    userKey TEXT PRIMARY KEY,
    reason TEXT NOT NULL,
    since INTEGER NOT NULL,
    jid TEXT NOT NULL,
    tag TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_warns (
    groupId TEXT NOT NULL,
    userId TEXT NOT NULL,
    warns INTEGER NOT NULL DEFAULT 0,
    reasons TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (groupId, userId)
  );

  CREATE TABLE IF NOT EXISTS wa_messages (
    id TEXT NOT NULL,
    remoteJid TEXT NOT NULL,
    participant TEXT NOT NULL DEFAULT '',
    fromMe INTEGER NOT NULL DEFAULT 0,
    message BLOB NOT NULL,
    encoding TEXT NOT NULL DEFAULT 'proto',
    updatedAt INTEGER NOT NULL,
    PRIMARY KEY (id, remoteJid, participant, fromMe)
  );
  CREATE INDEX IF NOT EXISTS idx_wa_messages_updatedAt ON wa_messages(updatedAt);
`);

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = engine.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    engine.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("users", "gender", "TEXT NOT NULL DEFAULT ''");
ensureColumn("users", "description", "TEXT NOT NULL DEFAULT ''");
ensureColumn("users", "birthday", "TEXT NOT NULL DEFAULT ''");
ensureColumn("users", "stickerPack", "TEXT NOT NULL DEFAULT ''");
ensureColumn("users", "stickerAuthor", "TEXT NOT NULL DEFAULT ''");
ensureColumn("users", "marriedTo", "TEXT NOT NULL DEFAULT ''");
ensureColumn("users", "marriedAt", "INTEGER NOT NULL DEFAULT 0");

ensureColumn("groups", "bye", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("groups", "nsfw", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("groups", "avisos", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("groups", "onlyadmin", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("wa_messages", "encoding", "TEXT NOT NULL DEFAULT 'json'");

const stmtUpsertUser = engine.prepare(`
  INSERT INTO users (
    id, number, lid, pushName, gender, description, birthday,
    stickerPack, stickerAuthor, marriedTo, marriedAt, exp, level, commandsUsed, banned, registeredAt
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    number = excluded.number,
    lid = excluded.lid,
    pushName = excluded.pushName,
    gender = excluded.gender,
    description = excluded.description,
    birthday = excluded.birthday,
    stickerPack = excluded.stickerPack,
    stickerAuthor = excluded.stickerAuthor,
    marriedTo = excluded.marriedTo,
    marriedAt = excluded.marriedAt,
    exp = excluded.exp,
    level = excluded.level,
    commandsUsed = excluded.commandsUsed,
    banned = excluded.banned
`);

const stmtUpsertGroup = engine.prepare(`
  INSERT INTO groups (id, name, welcome, bye, antilink, nsfw, avisos, onlyadmin, commandsUsed, registeredAt)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    welcome = excluded.welcome,
    bye = excluded.bye,
    antilink = excluded.antilink,
    nsfw = excluded.nsfw,
    avisos = excluded.avisos,
    onlyadmin = excluded.onlyadmin,
    commandsUsed = excluded.commandsUsed
`);

const stmtUpsertCoin = engine.prepare(`
  INSERT INTO group_coins (groupId, userId, coin)
  VALUES (?, ?, ?)
  ON CONFLICT(groupId, userId) DO UPDATE SET
    coin = excluded.coin
`);

const stmtUpsertActivity = engine.prepare(`
  INSERT INTO group_activity (groupId, userId, messages, lastSeen)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(groupId, userId) DO UPDATE SET
    messages = excluded.messages,
    lastSeen = excluded.lastSeen
`);

const stmtUpsertCmd = engine.prepare(`
  INSERT INTO command_stats (command, count)
  VALUES (?, ?)
  ON CONFLICT(command) DO UPDATE SET
    count = excluded.count
`);

const stmtInsertMarriageHistory = engine.prepare(`
  INSERT INTO marriage_history (userId, partnerId, partnerName, marriedAt, divorcedAt)
  VALUES (?, ?, ?, ?, 0)
`);

const stmtCloseMarriageHistory = engine.prepare(`
  UPDATE marriage_history
  SET divorcedAt = ?
  WHERE userId = ? AND partnerId = ? AND divorcedAt = 0
`);

const stmtGetMarriageHistory = engine.prepare(`
  SELECT partnerId, partnerName, marriedAt, divorcedAt
  FROM marriage_history
  WHERE userId = ?
  ORDER BY marriedAt DESC
`);

const stmtInsertMuted = engine.prepare("INSERT OR IGNORE INTO muted_users (groupId, userKey) VALUES (?, ?)");
const stmtDeleteMuted = engine.prepare("DELETE FROM muted_users WHERE groupId = ? AND userKey = ?");
const stmtGetAllMuted = engine.prepare("SELECT groupId, userKey FROM muted_users");
const stmtUpsertWaMessage = engine.prepare(`
  INSERT INTO wa_messages (id, remoteJid, participant, fromMe, message, encoding, updatedAt)
  VALUES (?, ?, ?, ?, ?, 'proto', ?)
  ON CONFLICT(id, remoteJid, participant, fromMe) DO UPDATE SET
    message = excluded.message,
    encoding = excluded.encoding,
    updatedAt = excluded.updatedAt
`);
const stmtGetWaMessage = engine.prepare(`
  SELECT message, encoding FROM wa_messages
  WHERE id = ? AND remoteJid = ? AND participant = ? AND fromMe = ?
`);
const stmtPruneWaMessages = engine.prepare(`
  DELETE FROM wa_messages
  WHERE rowid NOT IN (
    SELECT rowid FROM wa_messages ORDER BY updatedAt DESC, rowid DESC LIMIT 5000
  )
`);
let waMessageWrites = 0;

const stmtUpsertAfk = engine.prepare(`
  INSERT INTO afk_users (userKey, reason, since, jid, tag)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(userKey) DO UPDATE SET
    reason = excluded.reason,
    since = excluded.since,
    jid = excluded.jid,
    tag = excluded.tag
`);
const stmtDeleteAfk = engine.prepare("DELETE FROM afk_users WHERE userKey = ?");
const stmtGetAllAfk = engine.prepare("SELECT userKey, reason, since, jid, tag FROM afk_users");

const stmtGetWarn = engine.prepare("SELECT warns, reasons FROM user_warns WHERE groupId = ? AND userId = ?");
const stmtUpsertWarn = engine.prepare(`
  INSERT INTO user_warns (groupId, userId, warns, reasons)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(groupId, userId) DO UPDATE SET
    warns = excluded.warns,
    reasons = excluded.reasons
`);
const stmtDeleteWarn = engine.prepare("DELETE FROM user_warns WHERE groupId = ? AND userId = ?");

const stmtGetUser = engine.prepare("SELECT * FROM users WHERE id = ?");
const stmtGetGroup = engine.prepare("SELECT * FROM groups WHERE id = ?");
const stmtGetCoin = engine.prepare("SELECT coin FROM group_coins WHERE groupId = ? AND userId = ?");
const stmtGetActivity = engine.prepare("SELECT messages, lastSeen FROM group_activity WHERE groupId = ? AND userId = ?");
const stmtGetGroupActivity = engine.prepare("SELECT groupId, userId, messages, lastSeen FROM group_activity WHERE groupId = ?");
const stmtTopCmds = engine.prepare("SELECT command, count FROM command_stats ORDER BY count DESC LIMIT ?");
const stmtCountUsers = engine.prepare("SELECT COUNT(*) as total FROM users");
const stmtCountGroups = engine.prepare("SELECT COUNT(*) as total FROM groups");
const stmtSumCmds = engine.prepare("SELECT COALESCE(SUM(count), 0) as total FROM command_stats");

const userCache = new Map<string, UserData>();
const groupCache = new Map<string, GroupData>();
const coinCache = new Map<string, number>();
const activityCache = new Map<string, GroupActivityEntry>();
const cmdCache = new Map<string, number>();

const mutedCache = new Map<string, Set<string>>();
const afkCache = new Map<string, AfkEntry>();

try {
  const mutedRows = stmtGetAllMuted.all() as Array<{ groupId: string; userKey: string }>;
  for (const r of mutedRows) {
    let set = mutedCache.get(r.groupId);
    if (!set) {
      set = new Set<string>();
      mutedCache.set(r.groupId, set);
    }
    set.add(r.userKey);
  }
} catch {}

try {
  const afkRows = stmtGetAllAfk.all() as Array<{
    userKey: string;
    reason: string;
    since: number;
    jid: string;
    tag: string;
  }>;
  for (const r of afkRows) {
    afkCache.set(r.userKey, {
      reason: r.reason,
      since: r.since,
      jid: r.jid,
      tag: r.tag
    });
  }
} catch {}

const dirtyUsers = new Set<string>();
const dirtyGroups = new Set<string>();
const dirtyCoins = new Set<string>();
const dirtyActivity = new Set<string>();
const dirtyCmds = new Set<string>();

let flushTimer: NodeJS.Timeout | null = null;

function coinKey(groupId: string, userId: string): string {
  return `${groupId}::${userId}`;
}

function mapUserRow(row: any): UserData {
  return {
    id: row.id,
    number: row.number,
    lid: row.lid,
    pushName: row.pushName,
    gender: row.gender || "",
    description: row.description || "",
    birthday: row.birthday || "",
    stickerPack: row.stickerPack || "",
    stickerAuthor: row.stickerAuthor || "",
    marriedTo: row.marriedTo || "",
    marriedAt: row.marriedAt || 0,
    exp: row.exp,
    level: row.level,
    commandsUsed: row.commandsUsed,
    banned: Boolean(row.banned),
    registeredAt: row.registeredAt
  };
}

function mapGroupRow(row: any): GroupData {
  return {
    id: row.id,
    name: row.name,
    welcome: Boolean(row.welcome),
    bye: Boolean(row.bye),
    antilink: Boolean(row.antilink),
    nsfw: Boolean(row.nsfw),
    avisos: Boolean(row.avisos),
    onlyadmin: Boolean(row.onlyadmin),
    commandsUsed: row.commandsUsed,
    registeredAt: row.registeredAt
  };
}

function commitDirty(): void {
  if (
    !dirtyUsers.size &&
    !dirtyGroups.size &&
    !dirtyCoins.size &&
    !dirtyActivity.size &&
    !dirtyCmds.size
  ) {
    return;
  }

  engine.exec("BEGIN TRANSACTION");
  try {
    for (const id of dirtyUsers) {
      const u = userCache.get(id);
      if (u) {
        stmtUpsertUser.run(
          u.id,
          u.number,
          u.lid,
          u.pushName,
          u.gender,
          u.description,
          u.birthday,
          u.stickerPack,
          u.stickerAuthor,
          u.marriedTo,
          u.marriedAt,
          u.exp,
          u.level,
          u.commandsUsed,
          u.banned ? 1 : 0,
          u.registeredAt
        );
      }
    }

    for (const id of dirtyGroups) {
      const g = groupCache.get(id);
      if (g) {
        stmtUpsertGroup.run(
          g.id,
          g.name,
          g.welcome ? 1 : 0,
          g.bye ? 1 : 0,
          g.antilink ? 1 : 0,
          g.nsfw ? 1 : 0,
          g.avisos ? 1 : 0,
          g.onlyadmin ? 1 : 0,
          g.commandsUsed,
          g.registeredAt
        );
      }
    }

    for (const key of dirtyCoins) {
      const amount = coinCache.get(key);
      if (amount !== undefined) {
        const sep = key.indexOf("::");
        const groupId = key.slice(0, sep);
        const userId = key.slice(sep + 2);
        stmtUpsertCoin.run(groupId, userId, amount);
      }
    }

    for (const key of dirtyActivity) {
      const entry = activityCache.get(key);
      if (entry) {
        stmtUpsertActivity.run(entry.groupId, entry.userId, entry.messages, entry.lastSeen);
      }
    }

    for (const cmd of dirtyCmds) {
      const count = cmdCache.get(cmd);
      if (count !== undefined) stmtUpsertCmd.run(cmd, count);
    }

    engine.exec("COMMIT");
    dirtyUsers.clear();
    dirtyGroups.clear();
    dirtyCoins.clear();
    dirtyActivity.clear();
    dirtyCmds.clear();
  } catch (err) {
    engine.exec("ROLLBACK");
    throw err;
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      commitDirty();
    } catch {}
  }, 2000);
  flushTimer.unref();
}

export const db = {
  get __engine() {
    return engine;
  },

  storeWaMessage(key: proto.IMessageKey, message: proto.IMessage): void {
    if (!key?.id || !key.remoteJid || !message) return;
    try {
      stmtUpsertWaMessage.run(
        key.id,
        key.remoteJid,
        key.participant || "",
        key.fromMe ? 1 : 0,
        proto.Message.encode(message).finish(),
        Date.now()
      );
      waMessageWrites++;
      if (waMessageWrites >= 100) {
        stmtPruneWaMessages.run();
        waMessageWrites = 0;
      }
    } catch {}
  },

  getStoredWaMessage(key: proto.IMessageKey): proto.IMessage | undefined {
    if (!key?.id || !key.remoteJid) return undefined;
    try {
      const row = stmtGetWaMessage.get(
        key.id,
        key.remoteJid,
        key.participant || "",
        key.fromMe ? 1 : 0
      ) as { message?: Uint8Array | string; encoding?: string } | undefined;
      if (!row?.message) return undefined;
      if (row.encoding === "json") {
        return JSON.parse(String(row.message), BufferJSON.reviver) as proto.IMessage;
      }
      return proto.Message.decode(row.message as Uint8Array) as proto.IMessage;
    } catch {
      return undefined;
    }
  },

  muted: mutedCache,
  afk: afkCache,

  addMuted(groupId: string, keys: string[]): void {
    let set = mutedCache.get(groupId);
    if (!set) {
      set = new Set<string>();
      mutedCache.set(groupId, set);
    }
    for (const k of keys) {
      if (!k) continue;
      set.add(k);
      try {
        stmtInsertMuted.run(groupId, k);
      } catch {}
    }
  },

  removeMuted(groupId: string, keys: string[]): void {
    const set = mutedCache.get(groupId);
    for (const k of keys) {
      if (!k) continue;
      set?.delete(k);
      try {
        stmtDeleteMuted.run(groupId, k);
      } catch {}
    }
  },

  setAfk(keys: string[], entry: AfkEntry): void {
    for (const k of keys) {
      if (!k) continue;
      afkCache.set(k, entry);
      try {
        stmtUpsertAfk.run(k, entry.reason, entry.since, entry.jid, entry.tag);
      } catch {}
    }
  },

  clearAfk(keys: string[]): void {
    for (const k of keys) {
      if (!k) continue;
      afkCache.delete(k);
      try {
        stmtDeleteAfk.run(k);
      } catch {}
    }
  },

  getWarns(groupId: string, userId: string): { warns: number; reasons: WarnReasonEntry[] } {
    const row = stmtGetWarn.get(groupId, userId) as { warns: number; reasons: string } | undefined;
    if (!row) return { warns: 0, reasons: [] };
    try {
      const reasons = JSON.parse(row.reasons);
      return { warns: row.warns, reasons: Array.isArray(reasons) ? reasons : [] };
    } catch {
      return { warns: row.warns, reasons: [] };
    }
  },

  addWarn(
    groupId: string,
    userId: string,
    reason = "Sin motivo",
    by = "",
    byJid = ""
  ): { warns: number; reasons: WarnReasonEntry[] } {
    const current = this.getWarns(groupId, userId);
    const nextWarns = current.warns + 1;
    const now = new Date();
    const date = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
    const entry: WarnReasonEntry = by ? { reason, date, by, byJid } : reason;
    const nextReasons = [...current.reasons, entry];
    stmtUpsertWarn.run(groupId, userId, nextWarns, JSON.stringify(nextReasons));
    return { warns: nextWarns, reasons: nextReasons };
  },

  removeWarn(groupId: string, userId: string): { warns: number; reasons: WarnReasonEntry[] } {
    const current = this.getWarns(groupId, userId);
    const nextWarns = Math.max(0, current.warns - 1);
    const nextReasons = current.reasons.slice(0, nextWarns);
    if (nextWarns === 0) {
      stmtDeleteWarn.run(groupId, userId);
    } else {
      stmtUpsertWarn.run(groupId, userId, nextWarns, JSON.stringify(nextReasons));
    }
    return { warns: nextWarns, reasons: nextReasons };
  },

  clearWarns(groupId: string, userId: string): void {
    stmtDeleteWarn.run(groupId, userId);
  },

  hasUser(id: string): boolean {
    if (userCache.has(id)) return true;
    const row = stmtGetUser.get(id);
    if (!row) return false;
    userCache.set(id, mapUserRow(row));
    return true;
  },

  getUser(id: string, meta?: { number?: string; lid?: string; pushName?: string }): UserData {
    let user = userCache.get(id);

    if (!user) {
      const row = stmtGetUser.get(id);
      if (row) {
        user = mapUserRow(row);
        userCache.set(id, user);
      }
    }

    if (!user) {
      user = {
        id,
        number: meta?.number || id.split("@")[0],
        lid: meta?.lid || "",
        pushName: meta?.pushName || "Usuario",
        gender: "",
        description: "",
        birthday: "",
        stickerPack: "",
        stickerAuthor: "",
        marriedTo: "",
        marriedAt: 0,
        exp: 0,
        level: 1,
        commandsUsed: 0,
        banned: false,
        registeredAt: Date.now()
      };
      userCache.set(id, user);
      dirtyUsers.add(id);
      scheduleFlush();
    } else if (meta) {
      let dirty = false;
      if (meta.number && user.number !== meta.number) {
        user.number = meta.number;
        dirty = true;
      }
      if (meta.lid && user.lid !== meta.lid) {
        user.lid = meta.lid;
        dirty = true;
      }
      if (meta.pushName && meta.pushName !== "Usuario" && user.pushName !== meta.pushName) {
        user.pushName = meta.pushName;
        dirty = true;
      }
      if (dirty) {
        dirtyUsers.add(id);
        scheduleFlush();
      }
    }

    return user;
  },

  updateUser(
    id: string,
    patch: Partial<
      Pick<
        UserData,
        "gender" | "description" | "birthday" | "stickerPack" | "stickerAuthor" | "marriedTo" | "marriedAt" | "banned"
      >
    >
  ): UserData {
    const user = this.getUser(id);
    Object.assign(user, patch);
    dirtyUsers.add(user.id);
    scheduleFlush();
    return user;
  },

  getCoin(groupId: string, userId: string): number {
    const key = coinKey(groupId, userId);
    const cached = coinCache.get(key);
    if (cached !== undefined) return cached;

    const row = stmtGetCoin.get(groupId, userId) as { coin: number } | undefined;
    const value = row ? row.coin : 100;
    coinCache.set(key, value);
    if (!row) {
      dirtyCoins.add(key);
      scheduleFlush();
    }
    return value;
  },

  setCoin(groupId: string, userId: string, amount: number): number {
    const key = coinKey(groupId, userId);
    const next = Math.max(0, Math.floor(amount));
    coinCache.set(key, next);
    dirtyCoins.add(key);
    scheduleFlush();
    return next;
  },

  addCoin(groupId: string, userId: string, delta: number): number {
    const current = this.getCoin(groupId, userId);
    return this.setCoin(groupId, userId, current + delta);
  },

  getBank(groupId: string, userId: string): number {
    const row = engine
      .prepare("SELECT bank FROM economy_accounts WHERE groupId = ? AND userId = ?")
      .get(groupId, userId) as { bank: number } | undefined;
    return row?.bank ?? 0;
  },

  setBank(groupId: string, userId: string, amount: number): number {
    const bank = Math.max(0, Math.floor(amount));
    engine
      .prepare(`
        INSERT INTO economy_accounts (groupId, userId, bank)
        VALUES (?, ?, ?)
        ON CONFLICT(groupId, userId) DO UPDATE SET bank = excluded.bank
      `)
      .run(groupId, userId, bank);
    return bank;
  },

  getEconomyCooldown(groupId: string, userId: string, action: string): number {
    const row = engine
      .prepare("SELECT usedAt FROM economy_cooldowns WHERE groupId = ? AND userId = ? AND action = ?")
      .get(groupId, userId, action) as { usedAt: number } | undefined;
    return row?.usedAt ?? 0;
  },

  setEconomyCooldown(groupId: string, userId: string, action: string, usedAt = Date.now()): void {
    engine
      .prepare(`
        INSERT INTO economy_cooldowns (groupId, userId, action, usedAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(groupId, userId, action) DO UPDATE SET usedAt = excluded.usedAt
      `)
      .run(groupId, userId, action, usedAt);
  },

  getInventory(groupId: string, userId: string, itemId: string): number {
    const row = engine
      .prepare("SELECT quantity FROM economy_inventory WHERE groupId = ? AND userId = ? AND itemId = ?")
      .get(groupId, userId, itemId) as { quantity: number } | undefined;
    return row?.quantity ?? 0;
  },

  addInventory(groupId: string, userId: string, itemId: string, amount: number): number {
    const quantity = Math.max(0, this.getInventory(groupId, userId, itemId) + Math.floor(amount));
    engine
      .prepare(`
        INSERT INTO economy_inventory (groupId, userId, itemId, quantity)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(groupId, userId, itemId) DO UPDATE SET quantity = excluded.quantity
      `)
      .run(groupId, userId, itemId, quantity);
    return quantity;
  },

  getEconomyBoard(groupId: string, limit: number, offset: number): Array<{
    userId: string;
    pushName: string;
    wallet: number;
    bank: number;
    total: number;
  }> {
    commitDirty();
    return engine
      .prepare(`
        SELECT c.userId, COALESCE(u.pushName, 'Usuario') AS pushName,
          c.coin AS wallet, COALESCE(a.bank, 0) AS bank,
          c.coin + COALESCE(a.bank, 0) AS total
        FROM group_coins c
        LEFT JOIN users u ON u.id = c.userId
        LEFT JOIN economy_accounts a ON a.groupId = c.groupId AND a.userId = c.userId
        WHERE c.groupId = ?
        ORDER BY total DESC, c.userId ASC
        LIMIT ? OFFSET ?
      `)
      .all(groupId, limit, offset) as Array<{
        userId: string;
        pushName: string;
        wallet: number;
        bank: number;
        total: number;
      }>;
  },

  getEconomyInfo(groupId: string): { users: number; wallet: number; bank: number } {
    commitDirty();
    const row = engine
      .prepare(`
        SELECT COUNT(c.userId) AS users, COALESCE(SUM(c.coin), 0) AS wallet,
          COALESCE(SUM(a.bank), 0) AS bank
        FROM group_coins c
        LEFT JOIN economy_accounts a ON a.groupId = c.groupId AND a.userId = c.userId
        WHERE c.groupId = ?
      `)
      .get(groupId) as { users: number; wallet: number; bank: number };
    return row;
  },

  getLottery(groupId: string): { pot: number; tickets: Array<{ userId: string; amount: number }> } {
    const row = engine
      .prepare("SELECT pot, tickets FROM group_lottery WHERE groupId = ?")
      .get(groupId) as { pot: number; tickets: string } | undefined;
    if (!row) return { pot: 0, tickets: [] };
    const tickets = JSON.parse(row.tickets);
    return { pot: row.pot, tickets: Array.isArray(tickets) ? tickets : [] };
  },

  setLottery(groupId: string, pot: number, tickets: Array<{ userId: string; amount: number }>): void {
    engine
      .prepare(`
        INSERT INTO group_lottery (groupId, pot, tickets)
        VALUES (?, ?, ?)
        ON CONFLICT(groupId) DO UPDATE SET pot = excluded.pot, tickets = excluded.tickets
      `)
      .run(groupId, Math.max(0, Math.floor(pot)), JSON.stringify(tickets));
  },

  recordGroupActivity(groupId: string, userId: string, timestamp = Date.now()): GroupActivityEntry {
    const key = coinKey(groupId, userId);
    let entry = activityCache.get(key);

    if (!entry) {
      const row = stmtGetActivity.get(groupId, userId) as { messages: number; lastSeen: number } | undefined;
      entry = {
        groupId,
        userId,
        messages: row ? row.messages : 0,
        lastSeen: row ? row.lastSeen : 0
      };
      activityCache.set(key, entry);
    }

    entry.messages += 1;
    entry.lastSeen = timestamp;
    dirtyActivity.add(key);
    scheduleFlush();
    return entry;
  },

  getInactiveMembers(
    groupId: string,
    participantIds: string[],
    inactiveDays = 3
  ): Array<{ userId: string; messages: number; lastSeen: number }> {
    commitDirty();
    const rows = stmtGetGroupActivity.all(groupId) as GroupActivityEntry[];
    const map = new Map<string, GroupActivityEntry>();
    for (const r of rows) map.set(r.userId, r);

    const cutoff = Date.now() - inactiveDays * 24 * 60 * 60 * 1000;
    const result: Array<{ userId: string; messages: number; lastSeen: number }> = [];

    for (const id of participantIds) {
      const info = map.get(id);
      const lastSeen = info?.lastSeen ?? 0;
      const messages = info?.messages ?? 0;
      if (lastSeen === 0 || lastSeen < cutoff) {
        result.push({ userId: id, messages, lastSeen });
      }
    }

    result.sort((a, b) => a.lastSeen - b.lastSeen);
    return result;
  },

  setMarriage(userA: string, userB: string, nameA = "Usuario", nameB = "Usuario", date = Date.now()): void {
    const a = this.getUser(userA);
    const b = this.getUser(userB);
    a.marriedTo = userB;
    a.marriedAt = date;
    b.marriedTo = userA;
    b.marriedAt = date;
    dirtyUsers.add(a.id);
    dirtyUsers.add(b.id);
    stmtInsertMarriageHistory.run(userA, userB, nameB, date);
    stmtInsertMarriageHistory.run(userB, userA, nameA, date);
    scheduleFlush();
  },

  clearMarriage(userId: string): string {
    const u = this.getUser(userId);
    const partnerId = u.marriedTo;
    const now = Date.now();
    if (partnerId) {
      const p = this.getUser(partnerId);
      if (p.marriedTo === userId) {
        p.marriedTo = "";
        p.marriedAt = 0;
        dirtyUsers.add(p.id);
      }
      stmtCloseMarriageHistory.run(now, userId, partnerId);
      stmtCloseMarriageHistory.run(now, partnerId, userId);
    }
    u.marriedTo = "";
    u.marriedAt = 0;
    dirtyUsers.add(u.id);
    scheduleFlush();
    return partnerId;
  },

  getMarriageHistory(userId: string): MarriageHistoryEntry[] {
    return stmtGetMarriageHistory.all(userId) as MarriageHistoryEntry[];
  },

  getGroup(id: string, name?: string): GroupData {
    let group = groupCache.get(id);

    if (!group) {
      const row = stmtGetGroup.get(id);
      if (row) {
        group = mapGroupRow(row);
        groupCache.set(id, group);
      }
    }

    if (!group) {
      group = {
        id,
        name: name || "Grupo",
        welcome: false,
        bye: false,
        antilink: false,
        nsfw: false,
        avisos: false,
        onlyadmin: false,
        commandsUsed: 0,
        registeredAt: Date.now()
      };
      groupCache.set(id, group);
      dirtyGroups.add(id);
      scheduleFlush();
    } else if (name && name !== "Grupo" && group.name !== name) {
      group.name = name;
      dirtyGroups.add(id);
      scheduleFlush();
    }

    return group;
  },

  setGroupSetting(
    id: string,
    key: "welcome" | "bye" | "antilink" | "nsfw" | "avisos" | "onlyadmin",
    value: boolean
  ): GroupData {
    const group = this.getGroup(id);
    group[key] = value;
    dirtyGroups.add(group.id);
    scheduleFlush();
    return group;
  },

  recordCommandUsage(params: {
    userId: string;
    number: string;
    lid: string;
    pushName: string;
    groupId: string;
    groupName?: string;
    commandName: string;
    expGain?: number;
  }): void {
    setImmediate(() => {
      const user = this.getUser(params.userId, {
        number: params.number,
        lid: params.lid,
        pushName: params.pushName
      });

      user.commandsUsed += 1;
      user.exp += params.expGain ?? Math.floor(Math.random() * 11) + 5;
      const nextLevel = Math.floor(user.exp / 100) + 1;
      if (nextLevel > user.level) user.level = nextLevel;
      dirtyUsers.add(user.id);

      const group = this.getGroup(params.groupId, params.groupName);
      group.commandsUsed += 1;
      dirtyGroups.add(group.id);

      const cmdKey = params.commandName.toLowerCase();
      let count = cmdCache.get(cmdKey);
      if (count === undefined) {
        const row = engine.prepare("SELECT count FROM command_stats WHERE command = ?").get(cmdKey) as { count?: number } | undefined;
        count = row?.count ?? 0;
      }
      cmdCache.set(cmdKey, count + 1);
      dirtyCmds.add(cmdKey);

      scheduleFlush();
    });
  },

  getTopCommands(limit = 10): Array<{ command: string; count: number }> {
    commitDirty();
    return stmtTopCmds.all(limit) as Array<{ command: string; count: number }>;
  },

  getStats(): { totalUsers: number; totalGroups: number; totalCommandsExecuted: number } {
    commitDirty();
    const users = stmtCountUsers.get() as { total: number };
    const groups = stmtCountGroups.get() as { total: number };
    const cmds = stmtSumCmds.get() as { total: number };
    return {
      totalUsers: users.total,
      totalGroups: groups.total,
      totalCommandsExecuted: cmds.total
    };
  },

  save(): void {
    scheduleFlush();
  },

  async flush(): Promise<void> {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    commitDirty();
  }
};
