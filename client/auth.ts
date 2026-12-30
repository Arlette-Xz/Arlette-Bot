import fs from "node:fs";
import path from "node:path";
import {
  initAuthCreds,
  BufferJSON,
  proto,
  type AuthenticationCreds,
  type SignalDataTypeMap
} from "baileys";

const DB_DIR = path.join(process.cwd(), "database");
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
const AUTH_DB_PATH = path.join(DB_DIR, "auth.db");

let db: any;
let stmtGet: any;
let stmtSet: any;
let stmtDel: any;

const cache = new Map<string, any>();

async function initDb(): Promise<void> {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

  if (typeof (globalThis as any).Bun !== "undefined") {
    const bunSqliteModule: string = "bun:sqlite";
    const { Database } = await import(bunSqliteModule);
    db = new Database(AUTH_DB_PATH);
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    db = new DatabaseSync(AUTH_DB_PATH);
  }

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA temp_store = MEMORY;
    CREATE TABLE IF NOT EXISTS auth_store (
      id TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  stmtGet = db.prepare("SELECT value FROM auth_store WHERE id = ?");
  stmtSet = db.prepare(
    "INSERT INTO auth_store (id, value) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value"
  );
  stmtDel = db.prepare("DELETE FROM auth_store WHERE id = ?");
}

await initDb();

function readData<T>(key: string): T | null {
  if (cache.has(key)) return cache.get(key);
  const row = stmtGet.get(key) as { value?: string } | undefined;
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value, BufferJSON.reviver);
    cache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeData(key: string, data: unknown): void {
  if (data === null || data === undefined) {
    removeData(key);
    return;
  }
  cache.set(key, data);
  stmtSet.run(key, JSON.stringify(data, BufferJSON.replacer));
}

function removeData(key: string): void {
  cache.delete(key);
  stmtDel.run(key);
}

export function clearSessionFiles(): void {
  try {
    cache.clear();
    db?.close?.();
  } catch {}

  for (const suffix of ["", "-wal", "-shm"]) {
    const file = `${AUTH_DB_PATH}${suffix}`;
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch {}
  }
}

export async function useSQLiteAuthState() {
  if (!db || !stmtGet) await initDb();

  const creds: AuthenticationCreds = readData<AuthenticationCreds>("creds") || initAuthCreds();
  const hasRegistered = Boolean(creds?.registered) || Boolean(stmtGet.get("creds"));

  return {
    state: {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
          const result: { [id: string]: SignalDataTypeMap[T] } = {};
          for (let i = 0; i < ids.length; i++) {
            const id = ids[i];
            let val = readData<any>(`${type}-${id}`);
            if (type === "app-state-sync-key" && val) {
              val = proto.Message.AppStateSyncKeyData.fromObject(val);
            }
            if (val) result[id] = val;
          }
          return result;
        },
        set: async (data: Record<string, Record<string, unknown>>) => {
          db.exec("BEGIN TRANSACTION");
          try {
            const categories = Object.keys(data);
            for (let i = 0; i < categories.length; i++) {
              const category = categories[i];
              const entries = data[category];
              const ids = Object.keys(entries);
              for (let j = 0; j < ids.length; j++) {
                const id = ids[j];
                writeData(`${category}-${id}`, entries[id]);
              }
            }
            db.exec("COMMIT");
          } catch (err) {
            db.exec("ROLLBACK");
            throw err;
          }
        }
      }
    },
    saveCreds: async () => writeData("creds", creds),
    hasRegistered,
    clearSession: clearSessionFiles,
    closeDb: () => {
      try {
        cache.clear();
        db.close();
      } catch {}
    }
  };
}
