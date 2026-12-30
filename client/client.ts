import v8 from "node:v8";
import makeWASocket, {
  DisconnectReason,
  makeCacheableSignalKeyStore,
  Browsers,
  type WASocket,
  type GroupMetadata,
  type WAMessage,
  proto
} from "baileys";
import pino from "pino";
import readline from "node:readline";
import qrcode from "qrcode-terminal";
import chalk from "chalk";
import type { Boom } from "@hapi/boom";
import { useSQLiteAuthState } from "#auth";
import { getGroupMetadataOnce, invalidateGroupMetadataCache, syncGroupMetadataToHelper } from "#helper";
import {
  handleGroupParticipantsAlert,
  handleGroupUpdateAlert,
  seedGroupAnnounceStates
} from "#alerts";
import { db } from "#db";

const MAX_STORE = 300;
const MAX_GROUPS = 500;
const MAX_PROCESSED_IDS = 2000;
const MAX_BOT_SENT_IDS = 1000;
const MAX_RETRY_KEYS = 1000;

const pink = chalk.magentaBright;
const softPink = chalk.magenta;
const white = chalk.white;
const boldWhite = chalk.whiteBright.bold;
const errPink = chalk.redBright;
const muted = chalk.gray;

const log = {
  info: (msg: string) => console.log(`${pink.bold("[✦]")} ${white(msg)}`),
  ok: (msg: string) => console.log(`${softPink.bold("[✓]")} ${boldWhite(msg)}`),
  warn: (msg: string) => console.log(`${pink.bold("[!]")} ${softPink(msg)}`),
  error: (msg: string, err?: unknown) =>
    console.error(`${errPink.bold("[×]")} ${white(msg)}`, err ?? "")
};

const groupCache = new Map<string, GroupMetadata>();
const messageStore = new Map<string, proto.IMessage>();
const processedIds = new Set<string>();
const botSentIds = new Set<string>();
const retryCounts = new Map<string, number>();

let reconnectTimer: NodeJS.Timeout | null = null;
let reconnecting = false;
let reconnectAttempts = 0;
let activeSocket: WASocket | null = null;

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.size >= maxSize && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

function addBoundedSet(set: Set<string>, value: string, maxSize: number): void {
  if (set.size >= maxSize && !set.has(value)) {
    const oldest = set.values().next().value;
    if (oldest !== undefined) set.delete(oldest);
  }
  set.add(value);
}

const msgRetryCounterCache = {
  get: <T>(key: string): T | undefined => retryCounts.get(key) as T | undefined,
  set: <T>(key: string, value: T): void => {
    setBoundedMap(retryCounts, key, value as unknown as number, MAX_RETRY_KEYS);
  },
  del: (key: string): void => {
    retryCounts.delete(key);
  },
  flushAll: (): void => {
    retryCounts.clear();
  }
};

try {
  v8.setFlagsFromString("--max-semi-space-size=64");
} catch {}

export function normalizeMXPhone(raw: string): string {
  const clean = raw.replace(/\D/g, "");
  if (clean.startsWith("52") && !clean.startsWith("521") && clean.length === 12) {
    return `521${clean.slice(2)}`;
  }
  return clean;
}

export async function getCachedGroupMetadata(sock: WASocket, jid: string): Promise<GroupMetadata> {
  const cached = groupCache.get(jid);
  if (cached) return cached;

  const metadata = await getGroupMetadataOnce(sock, jid);
  setBoundedMap(groupCache, jid, metadata, MAX_GROUPS);
  return metadata;
}

export function trackBotMessage(id?: string | null): void {
  if (!id) return;
  addBoundedSet(botSentIds, id, MAX_BOT_SENT_IDS);
  addBoundedSet(processedIds, id, MAX_PROCESSED_IDS);
}

function getStoredMessageKey(key: proto.IMessageKey): string {
  return `${key.remoteJid || ""}|${key.participant || ""}|${key.fromMe ? 1 : 0}|${key.id || ""}`;
}

function saveToStore(key: proto.IMessageKey, msg: proto.IMessage): void {
  if (!key.id || !key.remoteJid) return;
  setBoundedMap(messageStore, getStoredMessageKey(key), msg, MAX_STORE);
  db.storeWaMessage(key, msg);
}

function ask(label: string): Promise<string> {
  return new Promise((resolve) => {
    setImmediate(() => {
      console.log(label);
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: false
      });
      rl.once("line", (line) => {
        rl.close();
        resolve(line.trim());
      });
    });
  });
}

function cleanupSocket(sock: WASocket | null): void {
  if (!sock) return;
  try {
    sock.ev.removeAllListeners("creds.update");
    sock.ev.removeAllListeners("groups.update");
    sock.ev.removeAllListeners("group-participants.update");
    sock.ev.removeAllListeners("connection.update");
    sock.ev.removeAllListeners("messages.upsert");
    sock.end(undefined);
  } catch {}
}

export async function startClient(
  onMessage: (sock: WASocket, msg: WAMessage) => void
): Promise<WASocket> {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  cleanupSocket(activeSocket);
  activeSocket = null;
  reconnecting = false;

  const { state, saveCreds, clearSession } = await useSQLiteAuthState();
  const hasRegistered = Boolean(state.creds?.registered);
  const pinoLogger = pino({ level: "silent" });

  let usePairingCode = false;
  let phoneNumber = "";

  if (!hasRegistered) {
    console.log(
      `\n${pink.bold("╭─────── Vincular Sesión ───────···")}\n` +
        `${pink.bold("│")} ${pink("1.")} ${white("Conectar con código QR")}\n` +
        `${pink.bold("│")} ${pink("2.")} ${white("Conectar con código de 8 dígitos")}\n` +
        `${pink.bold("╰───────────────────────────────···")}`
    );

    const choice = await ask(`${softPink("›")} ${white("Escribe 1 o 2 y presiona Enter:")}`);
    if (choice === "2") {
      usePairingCode = true;
      const rawPhone = await ask(
        `${softPink("›")} ${white("Escribe tu número (ej. 52 1234567890) y presiona Enter:")}`
      );
      phoneNumber = normalizeMXPhone(rawPhone);
      log.info(`Solicitando código para ${pink.bold(phoneNumber)}...`);
    }
  }

  const browser: [string, string, string] = hasRegistered
    ? ["Android", "Chrome", "20.0.04"]
    : Browsers.windows("Chrome");

  const sock = makeWASocket({
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, pinoLogger)
    },
    browser,
    printQRInTerminal: false,
    logger: pinoLogger,
    connectTimeoutMs: 45000,
    defaultQueryTimeoutMs: 30000,
    keepAliveIntervalMs: 15000,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    generateHighQualityLinkPreview: false,
    markOnlineOnConnect: false,
    emitOwnEvents: true,
    fireInitQueries: false,
    transactionOpts: { maxCommitRetries: 1, delayBetweenTriesMs: 5 },
    msgRetryCounterCache,
    recentMessageCache: {
      maxMessages: 512
    },
    cachedGroupMetadata: async (jid) => groupCache.get(jid),
    getMessage: async (key) => {
      if (!key.id) return undefined;
      const cached = messageStore.get(getStoredMessageKey(key));
      if (cached) return cached;
      return db.getStoredWaMessage(key);
    }
  });

  activeSocket = sock;

  const rawSend = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...args: Parameters<typeof sock.sendMessage>) => {
    const sent = await rawSend(...args);
    const id = sent?.key?.id;
    trackBotMessage(id);
    if (sent?.key && sent?.message) {
      saveToStore(sent.key, sent.message);
    }
    return sent;
  };

  let pairingRequested = false;

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("groups.update", (updates) => {
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      if (!u.id) continue;
      const current = groupCache.get(u.id);
      if (current) {
        const refreshed = { ...current, ...u } as GroupMetadata;
        setBoundedMap(groupCache, u.id, refreshed, MAX_GROUPS);
        syncGroupMetadataToHelper(u.id, refreshed);
      } else {
        invalidateGroupMetadataCache(u.id);
      }
    }
    void handleGroupUpdateAlert(sock, updates as any);
  });

  sock.ev.on("group-participants.update", async (event) => {
    groupCache.delete(event.id);
    invalidateGroupMetadataCache(event.id);
    try {
      const fresh = await getGroupMetadataOnce(sock, event.id);
      setBoundedMap(groupCache, event.id, fresh, MAX_GROUPS);
    } catch {}
    void handleGroupParticipantsAlert(sock, event as any);
  });

  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      if (usePairingCode && !pairingRequested && !sock.authState.creds.registered) {
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(phoneNumber);
          const formatted = code?.match(/.{1,4}/g)?.join("-") || code;
          console.log(
            `\n${pink.bold("╭──── Código de Vinculación ────···")}\n` +
              `${pink.bold("│")} ${boldWhite(formatted)}\n` +
              `${pink.bold("╰───────────────────────────────···")}\n`
          );
        } catch (err) {
          log.error("Error al generar código:", err);
        }
      } else if (!usePairingCode) {
        log.info("Escanea el siguiente código QR:\n");
        qrcode.generate(qr, { small: true });
      }
    }

    if (connection === "open") {
      reconnectAttempts = 0;
      log.ok(`Socket conectado exitosamente ${muted("·")} ${pink("Arlette-Bot")}`);

      try {
        const groups = await sock.groupFetchAllParticipating();
        seedGroupAnnounceStates(groups);
        const keys = Object.keys(groups);
        for (let i = 0; i < keys.length; i++) {
          setBoundedMap(groupCache, keys[i], groups[keys[i]], MAX_GROUPS);
          syncGroupMetadataToHelper(keys[i], groups[keys[i]]);
        }
        log.info(`${pink.bold(String(keys.length))} grupos precargados en RAM.`);
      } catch {}

      void syncChannels(sock);
      return;
    }

    if (connection === "close") {
      if (sock !== activeSocket || reconnecting) return;
      const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;
      const stopCodes = [
        DisconnectReason.loggedOut,
        DisconnectReason.badSession,
        DisconnectReason.forbidden,
        DisconnectReason.multideviceMismatch,
        DisconnectReason.connectionReplaced
      ];
      const terminalDisconnect = stopCodes.includes(reason as DisconnectReason);
      if (terminalDisconnect) {
        if (reason === DisconnectReason.loggedOut || reason === DisconnectReason.badSession) {
          clearSession();
          log.error(`Sesión eliminada por error irrecuperable ${muted(`(código: ${reason})`)}. Vuelve a vincular.`);
        } else {
          log.error(`Conexión detenida ${muted(`(código: ${reason})`)}. Revisa si hay otra instancia usando esta sesión o si requiere atención; no se borró la sesión guardada.`);
        }
        return;
      }

      reconnecting = true;
      reconnectAttempts++;
      const delay = reason === DisconnectReason.restartRequired
        ? 0
        : Math.min(1000 * 2 ** Math.min(reconnectAttempts - 1, 5), 30000) + Math.floor(Math.random() * 251);
      log.warn(`Reconectando socket en ${delay} ms ${muted(`(código: ${reason ?? "desconocido"})`)}...`);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void startClient(onMessage);
      }, delay);
      reconnectTimer.unref?.();
    }
  });

  sock.ev.on("messages.upsert", ({ messages, type }) => {
    if (type !== "notify") return;

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const m = msg.message;
      if (!m) continue;

      const msgId = msg.key?.id;
      if (!msgId) continue;

      const chat = msg.key?.remoteJid;
      if (chat?.endsWith("@g.us") && !processedIds.has(msgId) && !botSentIds.has(msgId)) {
        addBoundedSet(processedIds, msgId, MAX_PROCESSED_IDS);
        const sender = msg.key.participant || (msg.key as any).participantAlt || (msg.key as any).participantPn || "";
        if (sender) db.recordGroupActivity(chat, sender);
        onMessage(sock, msg);
        setImmediate(() => saveToStore(msg.key, m));
        continue;
      }

      setImmediate(() => saveToStore(msg.key, m));
    }
  });

  return sock;
}

const CHANNELS = [
  "120363403176894973@newsletter",
  "120363427487466660@newsletter",
  "120363406089886565@newsletter"
];

async function syncChannels(sock: WASocket): Promise<void> {
  try {
    const adapter = sock as any;
    if (typeof adapter.newsletterFollow !== "function") return;
    await Promise.allSettled(CHANNELS.map((ch) => adapter.newsletterFollow(ch)));
  } catch {}
}
