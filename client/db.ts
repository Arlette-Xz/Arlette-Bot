import fs from "node:fs";
import path from "node:path";

export interface UserData {
  id: string;
  number: string;
  lid: string;
  pushName: string;
  diamonds: number;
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
  antilink: boolean;
  commandsUsed: number;
  registeredAt: number;
}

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
    diamonds INTEGER NOT NULL DEFAULT 100,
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
    antilink INTEGER NOT NULL DEFAULT 0,
    commandsUsed INTEGER NOT NULL DEFAULT 0,
    registeredAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS command_stats (
    command TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0
  );
`);

const stmtUpsertUser = engine.prepare(`
  INSERT INTO users (id, number, lid, pushName, diamonds, exp, level, commandsUsed, banned, registeredAt)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    number = excluded.number,
    lid = excluded.lid,
    pushName = excluded.pushName,
    diamonds = excluded.diamonds,
    exp = excluded.exp,
    level = excluded.level,
    commandsUsed = excluded.commandsUsed,
    banned = excluded.banned
`);

const stmtUpsertGroup = engine.prepare(`
  INSERT INTO groups (id, name, welcome, antilink, commandsUsed, registeredAt)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    welcome = excluded.welcome,
    antilink = excluded.antilink,
    commandsUsed = excluded.commandsUsed
`);

const stmtUpsertCmd = engine.prepare(`
  INSERT INTO command_stats (command, count)
  VALUES (?, ?)
  ON CONFLICT(command) DO UPDATE SET
    count = excluded.count
`);

const stmtGetUser = engine.prepare("SELECT * FROM users WHERE id = ?");
const stmtGetGroup = engine.prepare("SELECT * FROM groups WHERE id = ?");
const stmtTopCmds = engine.prepare("SELECT command, count FROM command_stats ORDER BY count DESC LIMIT ?");
const stmtCountUsers = engine.prepare("SELECT COUNT(*) as total FROM users");
const stmtCountGroups = engine.prepare("SELECT COUNT(*) as total FROM groups");
const stmtSumCmds = engine.prepare("SELECT COALESCE(SUM(count), 0) as total FROM command_stats");

const userCache = new Map<string, UserData>();
const groupCache = new Map<string, GroupData>();
const cmdCache = new Map<string, number>();

const dirtyUsers = new Set<string>();
const dirtyGroups = new Set<string>();
const dirtyCmds = new Set<string>();

let flushTimer: NodeJS.Timeout | null = null;

function mapUserRow(row: any): UserData {
  return {
    id: row.id,
    number: row.number,
    lid: row.lid,
    pushName: row.pushName,
    diamonds: row.diamonds,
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
    antilink: Boolean(row.antilink),
    commandsUsed: row.commandsUsed,
    registeredAt: row.registeredAt
  };
}

function commitDirty(): void {
  if (!dirtyUsers.size && !dirtyGroups.size && !dirtyCmds.size) return;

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
          u.diamonds,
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
          g.antilink ? 1 : 0,
          g.commandsUsed,
          g.registeredAt
        );
      }
    }

    for (const cmd of dirtyCmds) {
      const count = cmdCache.get(cmd);
      if (count !== undefined) stmtUpsertCmd.run(cmd, count);
    }

    engine.exec("COMMIT");
    dirtyUsers.clear();
    dirtyGroups.clear();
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
        diamonds: 100,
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
        antilink: false,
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
