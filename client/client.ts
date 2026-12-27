import v8 from "node:v8";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
  type WASocket,
  type GroupMetadata,
  proto
} from "baileys";
import pino from "pino";
import readline from "node:readline";
import qrcode from "qrcode-terminal";
import chalk from "chalk";
import type { Boom } from "@hapi/boom";
import { useSQLiteAuthState } from "#auth";
import { normalizeNumber, syncGroupMetadataToHelper } from "#helper";
import { installSoundStickerScraper } from "#stickers";
import {
  handleGroupParticipantsAlert,
  handleGroupUpdateAlert,
  seedGroupAnnounceStates
} from "#alerts";
import { db } from "#db";
import { isPrimarySocketForGroup } from "#subbots";

installSoundStickerScraper();

const MAX_STORE = 300;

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
const groupReconnectScope = {};
const retryCounts = new Map<string, number>();

export interface ClientStartOptions {
  phoneNumber?: string;
  authDbPath?: string;
  onPairingCode?: (code: string) => Promise<void> | void;
  onStatus?: (
    status: "connecting" | "online" | "offline" | "logged_out",
    number: string,
    socket: WASocket
  ) => Promise<void> | void;
}

const msgRetryCounterCache = {
  get: <T>(key: string): T | undefined => retryCounts.get(key) as T | undefined,
  set: <T>(key: string, value: T): void => {
    retryCounts.set(key, value as unknown as number);
    if (retryCounts.size > 1000) {
      const first = retryCounts.keys().next().value;
      if (first) retryCounts.delete(first);
    }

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

let cachedVersion: [number, number, number] | null = null;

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

  const metadata = await sock.groupMetadata(jid);
  groupCache.set(jid, metadata);
  return metadata;
}

export function trackBotMessage(id?: string | null): void {
  if (!id) return;
  botSentIds.add(id);
  processedIds.add(id);
}

function saveToStore(id: string, msg: proto.IMessage): void {
  if (messageStore.size >= MAX_STORE) {
    const firstKey = messageStore.keys().next().value;
    if (firstKey) messageStore.delete(firstKey);
  }
  messageStore.set(id, msg);
}

setInterval(() => {
  if (processedIds.size > 2000) processedIds.clear();
  if (botSentIds.size > 1000) botSentIds.clear();
}, 30_000).unref();

async function resolveWaVersion(): Promise<[number, number, number] | undefined> {
  if (cachedVersion) return cachedVersion;
  const res = await fetchLatestBaileysVersion().catch(() => null);
  if (res?.version && Array.isArray(res.version) && res.version.length === 3) {
    cachedVersion = res.version as [number, number, number];
    return cachedVersion;
  }
  return undefined;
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

export async function startClient(
  onMessage: (sock: WASocket, msg: proto.IWebMessageInfo) => void,
  startOptions: ClientStartOptions = {}
): Promise<WASocket> {
  installSoundStickerScraper();

  const { state, saveCreds, closeDb } = await useSQLiteAuthState(startOptions.authDbPath);
  const hasRegistered = Boolean(state.creds?.registered);
  const version = await resolveWaVersion();
  const pinoLogger = pino({ level: "silent" });

  let usePairingCode = Boolean(startOptions.phoneNumber) && !hasRegistered;
  let phoneNumber = startOptions.phoneNumber || "";

  if (!hasRegistered && !startOptions.phoneNumber) {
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
    ...(version ? { version } : {}),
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
      maxMessages: 512,
      ttlMs: 60 * 60 * 1000,
      groupReconnectScope
    },
    cachedGroupMetadata: async (jid) => groupCache.get(jid),
    getMessage: async (key) => {
      if (!key.id) return undefined;
      return messageStore.get(key.id);
    }
  });
  const requestedPhone = normalizeNumber(startOptions.phoneNumber || "");
  if (requestedPhone) {
    void startOptions.onStatus?.("connecting", requestedPhone, sock);
  }

  const rawSend = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...args: Parameters<typeof sock.sendMessage>) => {
    const sent = await rawSend(...args);
    const id = sent?.key?.id;
    trackBotMessage(id);
    if (id && sent?.message) {
      saveToStore(id, sent.message);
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
      if (current) groupCache.set(u.id, { ...current, ...u });
    }
    const primaryUpdates = updates.filter((update) =>
      Boolean(update.id && isPrimarySocketForGroup(sock, update.id))
    );
    if (primaryUpdates.length) void handleGroupUpdateAlert(sock, primaryUpdates as any);
  });

  sock.ev.on("group-participants.update", async (event) => {
    try {
      const fresh = await sock.groupMetadata(event.id);
      groupCache.set(event.id, fresh);
      syncGroupMetadataToHelper(event.id, fresh);
    } catch {}
    if (isPrimarySocketForGroup(sock, event.id)) {
      void handleGroupParticipantsAlert(sock, event as any);
    }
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
          await startOptions.onPairingCode?.(formatted || code);
        } catch (err) {
          log.error("Error al generar código:", err);
        }
      } else if (!usePairingCode) {
        log.info("Escanea el siguiente código QR:\n");
        qrcode.generate(qr, { small: true });
      }
    }

    if (connection === "open") {
      const connectedNumber = normalizeMXPhone(sock.user?.id || requestedPhone);
      if (connectedNumber) void startOptions.onStatus?.("online", connectedNumber, sock);
      log.ok(`Socket conectado exitosamente ${muted("·")} ${pink("Arlette-Bot")}`);

      try {
        const groups = await sock.groupFetchAllParticipating();
        seedGroupAnnounceStates(groups);
        const keys = Object.keys(groups);
        for (let i = 0; i < keys.length; i++) {
          groupCache.set(keys[i], groups[keys[i]]);
          syncGroupMetadataToHelper(keys[i], groups[keys[i]]);
        }
        log.info(`${pink.bold(String(keys.length))} grupos precargados en RAM.`);
      } catch {}

      void syncChannels(sock);
      return;
    }

    if (connection === "close") {
      const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;
      const disconnectedNumber = normalizeMXPhone(sock.user?.id || requestedPhone);
      const loggedOut = reason === DisconnectReason.loggedOut;
      if (disconnectedNumber) {
        void startOptions.onStatus?.(loggedOut ? "logged_out" : "offline", disconnectedNumber, sock);
      }
      closeDb();
      if (reason !== DisconnectReason.loggedOut) {
        log.warn(`Reconectando socket ${muted(`(código: ${reason ?? "desconocido"})`)}...`);
        setTimeout(() => void startClient(onMessage, startOptions), 1500);
      } else {
        log.error("Sesión cerrada. Borra 'database/auth.db' y vuelve a vincular.");
      }
    }
  });

  sock.ev.on("messages.upsert", ({ messages, type }) => {
    if (type !== "notify") return;

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const m = msg.message;
      if (!m) continue;

      const chat = msg.key?.remoteJid;
      if (!chat || !chat.endsWith("@g.us")) continue;

      const msgId = msg.key?.id;
      const socketNumber = normalizeNumber(sock.user?.id || "");
      const processedKey = `${socketNumber}:${msgId || ""}`;
      if (!msgId || processedIds.has(processedKey) || botSentIds.has(msgId)) continue;

      processedIds.add(processedKey);
      if (processedIds.size > 4000) processedIds.clear();
      saveToStore(msgId, m);

      const sender = msg.key?.participant || msg.key?.remoteJid || "";
      if (sender && isPrimarySocketForGroup(sock, chat)) db.recordGroupActivity(chat, sender);

      onMessage(sock, msg);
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
