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
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS group_features (
    groupId TEXT NOT NULL, feature TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}',
    PRIMARY KEY (groupId, feature)
  );
  CREATE TABLE IF NOT EXISTS gacha_catalog (
    characterId TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gender TEXT NOT NULL DEFAULT 'Desconocido',
    series TEXT NOT NULL DEFAULT 'Desconocida',
    value INTEGER NOT NULL DEFAULT 100,
    imageTag TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS gacha_characters (
    chatId TEXT NOT NULL,
    characterId TEXT NOT NULL,
    ownerId TEXT,
    name TEXT NOT NULL,
    gender TEXT NOT NULL DEFAULT 'Desconocido',
    series TEXT NOT NULL DEFAULT 'Desconocida',
    value INTEGER NOT NULL DEFAULT 100,
    claimedAt INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (chatId, characterId)
  );
  CREATE TABLE IF NOT EXISTS gacha_series_values (
    chatId TEXT NOT NULL,
    characterId TEXT NOT NULL,
    value INTEGER NOT NULL,
    PRIMARY KEY (chatId, characterId)
  );
  CREATE INDEX IF NOT EXISTS idx_gacha_owner ON gacha_characters(chatId, ownerId, value DESC);
  CREATE TABLE IF NOT EXISTS gacha_rolls (
    chatId TEXT NOT NULL,
    messageId TEXT NOT NULL,
    characterId TEXT NOT NULL,
    userId TEXT NOT NULL,
    expiresAt INTEGER NOT NULL,
    reservedUntil INTEGER NOT NULL,
    PRIMARY KEY (chatId, messageId)
  );
  CREATE TABLE IF NOT EXISTS gacha_votes (
    chatId TEXT NOT NULL,
    userId TEXT NOT NULL,
    characterId TEXT NOT NULL,
    votedAt INTEGER NOT NULL,
    PRIMARY KEY (chatId, userId, characterId)
  );
  CREATE TABLE IF NOT EXISTS gacha_cooldowns (
    chatId TEXT NOT NULL,
    userId TEXT NOT NULL,
    action TEXT NOT NULL,
    readyAt INTEGER NOT NULL,
    PRIMARY KEY (chatId, userId, action)
  );
  CREATE TABLE IF NOT EXISTS gacha_favorites (
    chatId TEXT NOT NULL, userId TEXT NOT NULL, characterId TEXT NOT NULL,
    PRIMARY KEY (chatId, userId)
  );
  CREATE TABLE IF NOT EXISTS gacha_user_prefs (
    userId TEXT PRIMARY KEY, claimMessage TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS gacha_sales (
    chatId TEXT NOT NULL, characterId TEXT NOT NULL, sellerId TEXT NOT NULL, price INTEGER NOT NULL, createdAt INTEGER NOT NULL,
    PRIMARY KEY (chatId, characterId)
  );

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
ensureColumn("gacha_catalog", "imageTag", "TEXT NOT NULL DEFAULT ''");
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

  getGroupFeature<T = Record<string, unknown>>(groupId: string, feature: string): T | undefined {
    const row = engine.prepare(`SELECT data FROM group_features WHERE groupId = ? AND feature = ?`).get(groupId, feature) as { data: string } | undefined;
    if (!row) return undefined;
    try { return JSON.parse(row.data) as T; } catch { return undefined; }
  },

  setGroupFeature(groupId: string, feature: string, value: unknown): void {
    engine.prepare(`INSERT INTO group_features (groupId, feature, data) VALUES (?, ?, ?) ON CONFLICT(groupId, feature) DO UPDATE SET data = excluded.data`).run(groupId, feature, JSON.stringify(value));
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

  getGroupActivity(groupId: string, userId: string): GroupActivityEntry {
    commitDirty();
    const aliases = new Set<string>([userId]);
    const numberFromId = userId.split("@")[0].replace(/\D/g, "");
    const linkedUsers = numberFromId
      ? engine.prepare(`SELECT id, lid, number FROM users WHERE id = ? OR lid = ? OR number = ?`).all(userId, userId, numberFromId) as Array<{ id: string; lid: string; number: string }>
      : engine.prepare(`SELECT id, lid, number FROM users WHERE id = ? OR lid = ?`).all(userId, userId) as Array<{ id: string; lid: string; number: string }>;
    for (const linked of linkedUsers) {
      if (linked.id) aliases.add(linked.id);
      if (linked.lid) aliases.add(linked.lid);
      const number = String(linked.number || "").replace(/\D/g, "");
      if (number) aliases.add(`${number}@s.whatsapp.net`);
    }
    const rows = engine
      .prepare(`SELECT userId, messages, lastSeen FROM group_activity WHERE groupId = ? AND userId IN (${Array.from(aliases, () => "?").join(",")})`)
      .all(groupId, ...aliases) as Array<{ userId: string; messages: number; lastSeen: number }>;
    return {
      groupId,
      userId,
      messages: rows.reduce((maximum, row) => Math.max(maximum, row.messages), 0),
      lastSeen: rows.reduce((latest, row) => Math.max(latest, row.lastSeen), 0)
    };
  },

  getInactiveMembers(
    groupId: string,
    participantIds: string[],
    inactiveDays = 3
  ): Array<{ userId: string; messages: number; lastSeen: number }> {
    commitDirty();
    const cutoff = Date.now() - inactiveDays * 24 * 60 * 60 * 1000;
    const result: Array<{ userId: string; messages: number; lastSeen: number }> = [];
    const seen = new Set<string>();

    for (const id of participantIds) {
      const numberFromId = id.split("@")[0].replace(/\D/g, "");
      const linkedUsers = numberFromId
        ? engine.prepare(`SELECT id, lid, number FROM users WHERE id = ? OR lid = ? OR number = ?`).all(id, id, numberFromId) as Array<{ id: string; lid: string; number: string }>
        : engine.prepare(`SELECT id, lid, number FROM users WHERE id = ? OR lid = ?`).all(id, id) as Array<{ id: string; lid: string; number: string }>;
      const user = linkedUsers[0];
      const canonical = user?.id || id;
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      const aliases = new Set<string>([id, canonical]);
      for (const linked of linkedUsers) {
        if (linked.id) aliases.add(linked.id);
        if (linked.lid) aliases.add(linked.lid);
        const number = String(linked.number || "").replace(/\D/g, "");
        if (number) aliases.add(`${number}@s.whatsapp.net`);
      }
      const rows = engine
        .prepare(`SELECT userId, messages, lastSeen FROM group_activity WHERE groupId = ? AND userId IN (${Array.from(aliases, () => "?").join(",")})`)
        .all(groupId, ...aliases) as Array<{ userId: string; messages: number; lastSeen: number }>;
      const lastSeen = rows.reduce((latest, row) => Math.max(latest, row.lastSeen), 0);
      const messages = rows.reduce((maximum, row) => Math.max(maximum, row.messages), 0);
      if (lastSeen === 0 || lastSeen < cutoff) result.push({ userId: canonical, messages, lastSeen });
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

  seedGachaCatalog(characters: Array<{ id: string; name: string; gender?: string; series?: string; value?: number; imageTag?: string }>): void {
    const insert = engine.prepare(`INSERT INTO gacha_catalog (characterId, name, gender, series, value, imageTag) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(characterId) DO UPDATE SET imageTag = CASE WHEN excluded.imageTag != '' THEN excluded.imageTag ELSE gacha_catalog.imageTag END`);
    engine.exec("BEGIN");
    try {
      for (const character of characters) insert.run(character.id, character.name, character.gender || "Desconocido", character.series || "Desconocida", Math.max(0, Math.floor(character.value || 100)), character.imageTag || "");
      engine.exec("COMMIT");
    } catch (error) {
      engine.exec("ROLLBACK");
      throw error;
    }
  },

  getGachaCooldown(chatId: string, userId: string, action: string): number {
    const row = engine.prepare(`SELECT readyAt FROM gacha_cooldowns WHERE chatId = ? AND userId = ? AND action = ?`).get(chatId, userId, action) as { readyAt: number } | undefined;
    return row?.readyAt || 0;
  },

  trySetGachaCooldown(chatId: string, userId: string, action: string, now: number, readyAt: number): number {
    engine.exec("BEGIN IMMEDIATE");
    try {
      const row = engine.prepare(`SELECT readyAt FROM gacha_cooldowns WHERE chatId = ? AND userId = ? AND action = ?`).get(chatId, userId, action) as { readyAt: number } | undefined;
      if (row && row.readyAt > now) {
        engine.exec("ROLLBACK");
        return row.readyAt;
      }
      engine.prepare(`INSERT INTO gacha_cooldowns (chatId, userId, action, readyAt) VALUES (?, ?, ?, ?) ON CONFLICT(chatId, userId, action) DO UPDATE SET readyAt = excluded.readyAt`).run(chatId, userId, action, readyAt);
      engine.exec("COMMIT");
      return 0;
    } catch (error) {
      engine.exec("ROLLBACK");
      throw error;
    }
  },

  setGachaCooldown(chatId: string, userId: string, action: string, readyAt: number): void {
    engine.prepare(`INSERT INTO gacha_cooldowns (chatId, userId, action, readyAt) VALUES (?, ?, ?, ?) ON CONFLICT(chatId, userId, action) DO UPDATE SET readyAt = excluded.readyAt`).run(chatId, userId, action, readyAt);
  },

  getGachaCatalogSize(): number {
    const row = engine.prepare(`SELECT COUNT(*) AS total FROM gacha_catalog`).get() as { total: number };
    return row.total;
  },

  getRandomGachaCharacter(chatId: string): { characterId: string; name: string; gender: string; series: string; value: number; imageTag: string } | undefined {
    return engine.prepare(`SELECT c.characterId, c.name, c.gender, c.series, c.value, c.imageTag FROM gacha_catalog c LEFT JOIN gacha_characters g ON g.chatId = ? AND g.characterId = c.characterId WHERE g.ownerId IS NULL ORDER BY RANDOM() LIMIT 1`).get(chatId) as any;
  },

  getGachaCharacter(chatId: string, characterId: string): { chatId: string; characterId: string; ownerId: string | null; name: string; gender: string; series: string; value: number; claimedAt: number } | undefined {
    return engine.prepare(`SELECT g.chatId, g.characterId, g.ownerId, g.name, g.gender, g.series, COALESCE(v.value, g.value) AS value, g.claimedAt FROM gacha_characters g LEFT JOIN gacha_series_values v ON v.chatId = g.chatId AND v.characterId = g.characterId WHERE g.chatId = ? AND g.characterId = ?`).get(chatId, characterId) as any;
  },

  getGachaOwnerName(chatId: string, characterId: string): string | null {
    const row = engine.prepare(`SELECT ownerId FROM gacha_characters WHERE chatId = ? AND characterId = ?`).get(chatId, characterId) as { ownerId: string | null } | undefined;
    return row?.ownerId ?? null;
  },

  saveGachaRoll(chatId: string, messageId: string, characterId: string, userId: string, expiresAt: number, reservedUntil: number): void {
    engine.prepare(`INSERT OR REPLACE INTO gacha_rolls (chatId, messageId, characterId, userId, expiresAt, reservedUntil) VALUES (?, ?, ?, ?, ?, ?)`).run(chatId, messageId, characterId, userId, expiresAt, reservedUntil);
    engine.prepare(`DELETE FROM gacha_rolls WHERE rowid NOT IN (SELECT rowid FROM gacha_rolls ORDER BY expiresAt DESC LIMIT 2000)`).run();
  },

  claimGachaRoll(chatId: string, messageId: string, userId: string, now: number): { status: "ok" | "missing" | "expired" | "reserved" | "claimed" | "storage_error"; name?: string; ownerId?: string; remaining?: number } {
    engine.exec("BEGIN IMMEDIATE");
    try {
      const roll = engine.prepare(`SELECT r.characterId, r.userId, r.expiresAt, r.reservedUntil, c.name, c.gender, c.series, c.value, g.ownerId FROM gacha_rolls r JOIN gacha_catalog c ON c.characterId = r.characterId LEFT JOIN gacha_characters g ON g.chatId = r.chatId AND g.characterId = r.characterId WHERE r.chatId = ? AND r.messageId = ?`).get(chatId, messageId) as any;
      if (!roll) { engine.exec("ROLLBACK"); return { status: "missing" }; }
      if (now > roll.expiresAt) { engine.prepare(`DELETE FROM gacha_rolls WHERE chatId = ? AND messageId = ?`).run(chatId, messageId); engine.exec("COMMIT"); return { status: "expired", name: roll.name }; }
      if (roll.ownerId) { engine.exec("COMMIT"); return { status: "claimed", name: roll.name, ownerId: roll.ownerId }; }
      if (roll.reservedUntil > now && roll.userId !== userId) { engine.exec("COMMIT"); return { status: "reserved", name: roll.name, ownerId: roll.userId, remaining: roll.reservedUntil - now }; }
      engine.prepare(`INSERT INTO gacha_characters (chatId, characterId, ownerId, name, gender, series, value, claimedAt) SELECT ?, characterId, ?, name, gender, series, value, ? FROM gacha_catalog WHERE characterId = ? ON CONFLICT(chatId, characterId) DO UPDATE SET ownerId = excluded.ownerId, claimedAt = excluded.claimedAt WHERE gacha_characters.ownerId IS NULL`).run(chatId, userId, now, roll.characterId);
      const assigned = engine.prepare(`SELECT ownerId FROM gacha_characters WHERE chatId = ? AND characterId = ?`).get(chatId, roll.characterId) as { ownerId: string | null } | undefined;
      if (assigned?.ownerId !== userId) {
        engine.exec("COMMIT");
        return { status: "claimed", name: roll.name, ownerId: assigned?.ownerId || undefined };
      }
      engine.prepare(`DELETE FROM gacha_rolls WHERE chatId = ? AND messageId = ?`).run(chatId, messageId);
      engine.exec("COMMIT");
      return { status: "ok", name: roll.name, ownerId: userId };
    } catch (error) {
      try { engine.exec("ROLLBACK"); } catch {}
      return { status: "storage_error" };
    }
  },

  getGachaHarem(chatId: string, userId: string, limit: number, offset: number): Array<{ characterId: string; name: string; gender: string; series: string; value: number; claimedAt: number }> {
    return engine.prepare(`SELECT g.characterId, g.name, g.gender, g.series, COALESCE(v.value, g.value) AS value, g.claimedAt FROM gacha_characters g LEFT JOIN gacha_series_values v ON v.chatId = g.chatId AND v.characterId = g.characterId WHERE g.chatId = ? AND g.ownerId = ? ORDER BY value DESC, g.name COLLATE NOCASE LIMIT ? OFFSET ?`).all(chatId, userId, limit, offset) as any;
  },

  getGachaHaremCount(chatId: string, userId: string): number {
    const row = engine.prepare(`SELECT COUNT(*) AS total FROM gacha_characters WHERE chatId = ? AND ownerId = ?`).get(chatId, userId) as { total: number };
    return row.total;
  },

  getGachaSeriesCount(): number {
    const row = engine.prepare(`SELECT COUNT(DISTINCT series) AS total FROM gacha_catalog`).get() as { total: number };
    return row.total;
  },

  getGachaSeries(query: string, limit = 25, offset = 0): Array<{ series: string; total: number }> {
    const filter = query ? `%${query}%` : "%";
    return engine.prepare(`SELECT series, COUNT(*) AS total FROM gacha_catalog WHERE series LIKE ? COLLATE NOCASE GROUP BY series ORDER BY series COLLATE NOCASE LIMIT ? OFFSET ?`).all(filter, limit, offset) as any;
  },

  getGachaSeriesCharacters(series: string, chatId: string, limit = 12): Array<{ name: string; value: number }> {
    return engine.prepare(`SELECT c.name, COALESCE(v.value, c.value) AS value FROM gacha_catalog c LEFT JOIN gacha_series_values v ON v.characterId = c.characterId AND v.chatId = ? WHERE c.series = ? COLLATE NOCASE ORDER BY value DESC, c.name COLLATE NOCASE LIMIT ?`).all(chatId, series, limit) as any;
  },

  findGachaCharacter(query: string): { characterId: string; name: string; gender: string; series: string; value: number } | undefined {
    return engine.prepare(`SELECT characterId, name, gender, series, value FROM gacha_catalog WHERE name = ? COLLATE NOCASE OR name LIKE ? COLLATE NOCASE ORDER BY CASE WHEN name = ? COLLATE NOCASE THEN 0 ELSE 1 END LIMIT 1`).get(query, `%${query}%`, query) as any;
  },

  voteGachaCharacter(chatId: string, userId: string, characterId: string, now: number): { status: "ok" | "cooldown" | "missing"; value?: number; remaining?: number } {
    engine.exec("BEGIN IMMEDIATE");
    try {
      const character = engine.prepare(`SELECT value FROM gacha_characters WHERE chatId = ? AND characterId = ?`).get(chatId, characterId) as { value: number } | undefined;
      if (!character) { engine.exec("ROLLBACK"); return { status: "missing" }; }
      const previous = engine.prepare(`SELECT votedAt FROM gacha_votes WHERE chatId = ? AND userId = ? AND characterId = ?`).get(chatId, userId, characterId) as { votedAt: number } | undefined;
      const cooldown = 60 * 60 * 1000;
      if (previous && now - previous.votedAt < cooldown) { engine.exec("ROLLBACK"); return { status: "cooldown", remaining: cooldown - (now - previous.votedAt) }; }
      const increase = Math.floor(Math.random() * 51) + 25;
      const previousValue = engine.prepare(`SELECT value FROM gacha_series_values WHERE chatId = ? AND characterId = ?`).get(chatId, characterId) as { value: number } | undefined;
      const value = (previousValue?.value ?? character.value) + increase;
      engine.prepare(`INSERT INTO gacha_series_values (chatId, characterId, value) VALUES (?, ?, ?) ON CONFLICT(chatId, characterId) DO UPDATE SET value = excluded.value`).run(chatId, characterId, value);
      engine.prepare(`UPDATE gacha_characters SET value = ? WHERE chatId = ? AND characterId = ?`).run(value, chatId, characterId);
      engine.prepare(`INSERT INTO gacha_votes (chatId, userId, characterId, votedAt) VALUES (?, ?, ?, ?) ON CONFLICT(chatId, userId, characterId) DO UPDATE SET votedAt = excluded.votedAt`).run(chatId, userId, characterId, now);
      engine.exec("COMMIT");
      return { status: "ok", value };
    } catch (error) { engine.exec("ROLLBACK"); throw error; }
  },

  getGachaTop(chatId: string, limit: number): Array<{ name: string; series: string; value: number; ownerId: string | null }> {
    return engine.prepare(`SELECT g.name, g.series, COALESCE(v.value, g.value) AS value, g.ownerId FROM gacha_characters g LEFT JOIN gacha_series_values v ON v.chatId = g.chatId AND v.characterId = g.characterId WHERE g.chatId = ? AND g.ownerId IS NOT NULL ORDER BY value DESC, g.name COLLATE NOCASE LIMIT ?`).all(chatId, limit) as any;
  },

  getGachaCatalogValueTop(chatId: string, limit: number, offset = 0): Array<{ characterId: string; name: string; series: string; value: number }> {
    return engine.prepare(`SELECT c.characterId, c.name, c.series, COALESCE(v.value, c.value) AS value FROM gacha_catalog c LEFT JOIN gacha_series_values v ON v.chatId = ? AND v.characterId = c.characterId ORDER BY value DESC, c.name COLLATE NOCASE LIMIT ? OFFSET ?`).all(chatId, limit, offset) as any;
  },

  getGachaValueTop(chatId: string, limit: number): Array<{ name: string; series: string; value: number }> {
    return engine.prepare(`SELECT c.name, c.series, COALESCE(v.value, g.value) AS value FROM gacha_catalog c JOIN gacha_characters g ON g.characterId = c.characterId AND g.chatId = ? LEFT JOIN gacha_series_values v ON v.chatId = g.chatId AND v.characterId = g.characterId WHERE g.ownerId IS NOT NULL ORDER BY value DESC, c.name COLLATE NOCASE LIMIT ?`).all(chatId, limit) as any;
  },

  getGachaFavorite(chatId: string, userId: string): string {
    const row = engine.prepare(`SELECT characterId FROM gacha_favorites WHERE chatId = ? AND userId = ?`).get(chatId, userId) as { characterId: string } | undefined;
    return row?.characterId || "";
  },

  setGachaFavorite(chatId: string, userId: string, characterId: string): void {
    if (!characterId) engine.prepare(`DELETE FROM gacha_favorites WHERE chatId = ? AND userId = ?`).run(chatId, userId);
    else engine.prepare(`INSERT INTO gacha_favorites (chatId, userId, characterId) VALUES (?, ?, ?) ON CONFLICT(chatId, userId) DO UPDATE SET characterId = excluded.characterId`).run(chatId, userId, characterId);
  },

  getGachaFavoriteTop(chatId: string, limit: number): Array<{ name: string; total: number }> {
    return engine.prepare(`SELECT c.name, COUNT(*) AS total FROM gacha_favorites f JOIN gacha_catalog c ON c.characterId = f.characterId WHERE f.chatId = ? GROUP BY f.characterId, c.name ORDER BY total DESC, c.name COLLATE NOCASE LIMIT ?`).all(chatId, limit) as any;
  },

  getGachaClaimMessage(userId: string): string {
    const row = engine.prepare(`SELECT claimMessage FROM gacha_user_prefs WHERE userId = ?`).get(userId) as { claimMessage: string } | undefined;
    return row?.claimMessage || "";
  },

  setGachaClaimMessage(userId: string, claimMessage: string): void {
    engine.prepare(`INSERT INTO gacha_user_prefs (userId, claimMessage) VALUES (?, ?) ON CONFLICT(userId) DO UPDATE SET claimMessage = excluded.claimMessage`).run(userId, claimMessage);
  },

  getGachaSales(chatId: string, now: number): Array<{ characterId: string; sellerId: string; price: number; createdAt: number; name: string; value: number }> {
    engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND createdAt <= ?`).run(chatId, now - 3 * 86400000);
    return engine.prepare(`SELECT s.characterId, s.sellerId, s.price, s.createdAt, c.name, COALESCE(v.value, c.value) AS value FROM gacha_sales s JOIN gacha_catalog c ON c.characterId = s.characterId LEFT JOIN gacha_characters g ON g.chatId = s.chatId AND g.characterId = s.characterId LEFT JOIN gacha_series_values v ON v.chatId = s.chatId AND v.characterId = s.characterId WHERE s.chatId = ? ORDER BY s.createdAt DESC`).all(chatId) as any;
  },

  getGachaSale(chatId: string, characterId: string): { characterId: string; sellerId: string; price: number; createdAt: number } | undefined {
    return engine.prepare(`SELECT characterId, sellerId, price, createdAt FROM gacha_sales WHERE chatId = ? AND characterId = ?`).get(chatId, characterId) as any;
  },

  setGachaSale(chatId: string, characterId: string, sellerId: string, price: number, now: number): boolean {
    const owner = engine.prepare(`SELECT ownerId FROM gacha_characters WHERE chatId = ? AND characterId = ?`).get(chatId, characterId) as { ownerId: string | null } | undefined;
    if (owner?.ownerId !== sellerId) return false;
    const result = engine.prepare(`INSERT INTO gacha_sales (chatId, characterId, sellerId, price, createdAt) VALUES (?, ?, ?, ?, ?) ON CONFLICT(chatId, characterId) DO UPDATE SET sellerId = excluded.sellerId, price = excluded.price, createdAt = excluded.createdAt WHERE gacha_sales.sellerId = excluded.sellerId`).run(chatId, characterId, sellerId, price, now);
    return result.changes > 0;
  },

  removeGachaSale(chatId: string, characterId: string, userId: string): boolean {
    return engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId = ? AND sellerId = ?`).run(chatId, characterId, userId).changes > 0;
  },

  buyGachaSale(chatId: string, characterId: string, buyerId: string, now: number): { status: "ok" | "missing" | "self" | "funds" | "stale"; sellerId?: string; price?: number } {
    engine.exec("BEGIN IMMEDIATE");
    try {
      const sale = engine.prepare(`SELECT sellerId, price FROM gacha_sales WHERE chatId = ? AND characterId = ? AND createdAt > ?`).get(chatId, characterId, now - 3 * 86400000) as { sellerId: string; price: number } | undefined;
      if (!sale) { engine.exec("ROLLBACK"); return { status: "missing" }; }
      if (sale.sellerId === buyerId) { engine.exec("ROLLBACK"); return { status: "self" }; }
      const own = engine.prepare(`SELECT ownerId FROM gacha_characters WHERE chatId = ? AND characterId = ?`).get(chatId, characterId) as { ownerId: string | null } | undefined;
      if (own?.ownerId !== sale.sellerId) { engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId = ?`).run(chatId, characterId); engine.exec("COMMIT"); return { status: "stale" }; }
      const buyerBalance = this.getCoin(chatId, buyerId);
      const sellerBalance = this.getCoin(chatId, sale.sellerId);
      if (buyerBalance < sale.price) { engine.exec("ROLLBACK"); return { status: "funds", sellerId: sale.sellerId, price: sale.price }; }
      engine.prepare(`INSERT INTO group_coins (groupId, userId, coin) VALUES (?, ?, ?) ON CONFLICT(groupId, userId) DO UPDATE SET coin = excluded.coin`).run(chatId, buyerId, buyerBalance - sale.price);
      engine.prepare(`INSERT INTO group_coins (groupId, userId, coin) VALUES (?, ?, ?) ON CONFLICT(groupId, userId) DO UPDATE SET coin = excluded.coin`).run(chatId, sale.sellerId, sellerBalance + sale.price);
      engine.prepare(`UPDATE gacha_characters SET ownerId = ?, claimedAt = ? WHERE chatId = ? AND characterId = ? AND ownerId = ?`).run(buyerId, now, chatId, characterId, sale.sellerId);
      engine.prepare(`DELETE FROM gacha_favorites WHERE chatId = ? AND userId = ? AND characterId = ?`).run(chatId, sale.sellerId, characterId);
      engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId = ?`).run(chatId, characterId);
      engine.exec("COMMIT");
      coinCache.set(coinKey(chatId, buyerId), buyerBalance - sale.price);
      coinCache.set(coinKey(chatId, sale.sellerId), sellerBalance + sale.price);
      dirtyCoins.delete(coinKey(chatId, buyerId));
      dirtyCoins.delete(coinKey(chatId, sale.sellerId));
      return { status: "ok", sellerId: sale.sellerId, price: sale.price };
    } catch (error) { try { engine.exec("ROLLBACK"); } catch {} throw error; }
  },

  transferGachaCharacters(chatId: string, characterIds: string[], fromId: string, toId: string, now: number): number {
    if (fromId === toId || !characterIds.length) return 0;
    engine.exec("BEGIN IMMEDIATE");
    try {
      let moved = 0;
      const update = engine.prepare(`UPDATE gacha_characters SET ownerId = ?, claimedAt = ? WHERE chatId = ? AND characterId = ? AND ownerId = ?`);
      const delSale = engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId = ?`);
      const delFavorite = engine.prepare(`DELETE FROM gacha_favorites WHERE chatId = ? AND userId = ? AND characterId = ?`);
      for (const characterId of characterIds) {
        const result = update.run(toId, now, chatId, characterId, fromId);
        if (result.changes) { moved++; delSale.run(chatId, characterId); delFavorite.run(chatId, fromId, characterId); }
      }
      engine.exec("COMMIT");
      return moved;
    } catch (error) { try { engine.exec("ROLLBACK"); } catch {} throw error; }
  },

  transferGachaCharacter(chatId: string, characterId: string, fromId: string, toId: string, now: number): boolean {
    if (fromId === toId) return false;
    engine.exec("BEGIN IMMEDIATE");
    try {
      const result = engine.prepare(`UPDATE gacha_characters SET ownerId = ?, claimedAt = ? WHERE chatId = ? AND characterId = ? AND ownerId = ?`).run(toId, now, chatId, characterId, fromId);
      if (!result.changes) { engine.exec("ROLLBACK"); return false; }
      engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId = ?`).run(chatId, characterId);
      engine.prepare(`DELETE FROM gacha_favorites WHERE chatId = ? AND userId = ? AND characterId = ?`).run(chatId, fromId, characterId);
      engine.exec("COMMIT"); return true;
    } catch (error) { try { engine.exec("ROLLBACK"); } catch {} throw error; }
  },

  tradeGachaCharacters(chatId: string, firstId: string, firstOwner: string, secondId: string, secondOwner: string, now: number): boolean {
    if (firstOwner === secondOwner || firstId === secondId) return false;
    engine.exec("BEGIN IMMEDIATE");
    try {
      const a = engine.prepare(`UPDATE gacha_characters SET ownerId = ?, claimedAt = ? WHERE chatId = ? AND characterId = ? AND ownerId = ?`).run(secondOwner, now, chatId, firstId, firstOwner);
      const b = engine.prepare(`UPDATE gacha_characters SET ownerId = ?, claimedAt = ? WHERE chatId = ? AND characterId = ? AND ownerId = ?`).run(firstOwner, now, chatId, secondId, secondOwner);
      if (!a.changes || !b.changes) { engine.exec("ROLLBACK"); return false; }
      engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId IN (?, ?)`).run(chatId, firstId, secondId);
      engine.prepare(`DELETE FROM gacha_favorites WHERE chatId = ? AND ((userId = ? AND characterId = ?) OR (userId = ? AND characterId = ?))`).run(chatId, firstOwner, firstId, secondOwner, secondId);
      engine.exec("COMMIT"); return true;
    } catch (error) { try { engine.exec("ROLLBACK"); } catch {} throw error; }
  },

  releaseGachaCharacter(chatId: string, characterId: string, ownerId: string): boolean {
    const result = engine.prepare(`UPDATE gacha_characters SET ownerId = NULL, claimedAt = 0 WHERE chatId = ? AND characterId = ? AND ownerId = ?`).run(chatId, characterId, ownerId);
    if (!result.changes) return false;
    engine.prepare(`DELETE FROM gacha_sales WHERE chatId = ? AND characterId = ?`).run(chatId, characterId);
    engine.prepare(`DELETE FROM gacha_favorites WHERE chatId = ? AND userId = ? AND characterId = ?`).run(chatId, ownerId, characterId);
    return true;
  },

  getGachaUserRollStats(chatId: string, userId: string): number {
    const row = engine.prepare(`SELECT COUNT(*) AS total FROM gacha_rolls WHERE chatId = ? AND userId = ?`).get(chatId, userId) as { total: number };
    return row.total;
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
