import "#logger";
import chalk from "chalk";
import type { WASocket, WAMessage } from "baileys";
import { settings } from "#settings";
import { startClient } from "#client";
import { loadCommands } from "#loader";
import { handle } from "#handler";
import { db } from "#db";
import { spawn, type ChildProcess } from "node:child_process";

// El proceso supervisor mantiene el bot activo y lo vuelve a levantar si se cae.
const SUPERVISED = process.env.ARLETTE_SUPERVISED === "1";
if (!SUPERVISED) {
  let child: ChildProcess | null = null;
  let stopping = false;
  let restarting = false;
  let pendingNotifyChat: string | null = null;
  let restartTimer: NodeJS.Timeout | null = null;

  const launch = () => {
    if (stopping) return;
    restarting = false;
    const childEnv = { ...process.env, ARLETTE_SUPERVISED: "1" };
    if (pendingNotifyChat) {
      childEnv.ARLETTE_NOTIFY_CHAT = pendingNotifyChat;
      pendingNotifyChat = null;
    }
    child = spawn(process.execPath, [...process.execArgv, process.argv[1]], {
      cwd: process.cwd(),
      env: childEnv,
      stdio: ["inherit", "inherit", "inherit", "ipc"]
    });

    child.on("message", (message: unknown) => {
      if (message && typeof message === "object" && "type" in message && message.type === "restart") {
        restarting = true;
        if ("notifyChat" in message && typeof message.notifyChat === "string") {
          pendingNotifyChat = message.notifyChat;
        }
        child?.kill("SIGTERM");
      }
    });

    child.once("error", (err) => console.error("Error iniciando el bot:", err));
    child.once("exit", (code, signal) => {
      child = null;
      if (stopping) return;
      console.warn(`El bot terminó (código ${code ?? "-"}, señal ${signal ?? "-"}). Reiniciando en 1 segundo...`);
      restartTimer = setTimeout(launch, restarting ? 250 : 1_000);
    });
  };

  const shutdown = (signal: NodeJS.Signals) => {
    if (stopping) return;
    stopping = true;
    if (restartTimer) clearTimeout(restartTimer);
    child?.kill(signal);
    const forceExit = setTimeout(() => process.exit(1), 7_000);
    forceExit.unref();
    child?.once("exit", () => {
      clearTimeout(forceExit);
      process.exit(0);
    });
    if (!child) process.exit(0);
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  const bootDelay = Math.max(0, Number(process.env.ARLETTE_BOOT_DELAY_MS) || 0);
  if (bootDelay) setTimeout(launch, bootDelay);
  else launch();
} else {

const MAX_RSS_MB = 300;
const GC_INTERVAL_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 5_000;

let socket: WASocket | null = null;
let commandsReady = false;
let closing = false;
let gcTimer: NodeJS.Timeout | null = null;

const pink = chalk.magentaBright;
const softPink = chalk.magenta;
const white = chalk.white;
const boldWhite = chalk.whiteBright.bold;
const errPink = chalk.redBright;

const banner = pink(
  [
    "⠀⠀⠀⠀⠀⠀⠀⢪⣾⣣⢏⢶⣿⢡⣿⣿⣿⣿⣿⣿⣿⣿⣷⠹⣿⣿⣿⣿⣷⠀⠀",
    "⠀⠀⠀⠀⠀⠀⢰⡿⠿⢁⠎⣾⡇⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣧⢿⣿⣿⣿⠃⠀⠀",
    "⠀⠀⠀⠀⠀⣼⣰⣶⢆⣮⢸⣿⠇⠿⣿⣿⣿⣿⡟⣿⣿⣿⣿⣿⢸⣿⣭⢹⠀⠇⠀",
    "⠀⠀⠀⠀⢸⡇⣿⡟⣼⠏⡘⡏⣤⠀⣿⣿⡟⣿⡇⢿⣿⢸⠟⢻⡏⢁⢿⡯⠀⠇⠀",
    "⠀⠀⠀⣴⣼⡇⣿⣇⢣⠊⣠⠀⠈⠀⢿⣿⡇⢹⡇⡜⢿⡈⠖⣾⡇⣾⣮⣥⡄⠀⠄⠀",
    "⠀⠀⣸⣿⢿⡇⣿⠰⠃⡞⠙⠀⢸⢸⣎⠻⣇⢳⡍⢁⠀⠁⠀⢿⡇⣿⣿⣿⢃⣄⠀⣰",
    "⠀⢰⣿⣿⢸⡇⣿⠸⢰⡇⠀⠀⣸⣿⣿⣷⣾⣾⡴⠛⠁⠀⣆⠈⡇⣿⡿⢣⣿⢣⡆⣿",
    "⠀⣼⣿⣿⡏⢿⢹⢸⣦⡻⠶⢾⣿⣿⣿⣿⣿⣿⡇⠘⠁⢠⣿⠐⢸⡟⣱⡿⣡⣿⡇⣿",
    "⠀⣿⣿⣿⣿⡌⡎⢰⡟⢿⣿⣯⣿⠛⠿⢿⣿⣟⢿⣾⣶⣿⠇⠀⢋⣾⢋⣴⣿⣿⢿⣿",
    "⠀⢹⣿⣿⣿⣿⣌⠈⠿⣿⣿⣿⡇⣾⣿⡆⣿⣿⣷⣶⣦⣐⢃⡴⢋⣵⣿⣿⣿⣿⢸",
    "⠀⠘⣿⣿⣿⣿⣿⣆⠀⠈⡛⢿⣙⠿⣿⡇⣿⣿⣿⣿⡿⡡⣪⣶⣿⣿⣿⣿⣿⡇⡾",
    "⠀⠀⠘⣿⣿⣿⣿⣿⡀⢀⣓⡑⢦⢉⣛⣛⣛⣛⣛⡛⢁⣾⣿⣿⣿⣿⣿⣿⣿⠱⠑",
    "⠀⠀⠀⠈⢿⣿⣿⢏⣶⣭⣛⠿⠎⠨⠟⢫⣭⣭⠻⢱⣿⣿⣿⣿⣿⣿⣿⡿⠁⢀⣴",
    "⠀⠀⠀⠀⠀⠙⠟⣼⣯⣝⠿⡷⠠⠀⢡⣴⣮⣝⡓⢸⣿⣿⣿⣿⣿⠿⠋⠀⣴⡿⢋"
  ].join("\n")
);

const log = {
  info: (msg: string) => console.log(`${pink.bold("[✦]")} ${white(msg)}`),
  ok: (msg: string) => console.log(`${softPink.bold("[✓]")} ${boldWhite(msg)}`),
  warn: (msg: string) => console.log(`${pink.bold("[!]")} ${softPink(msg)}`),
  error: (msg: string, err?: unknown) =>
    console.error(`${errPink.bold("[×]")} ${white(msg)}`, err ?? "")
};

function startMemoryGuard(): void {
  if (typeof global.gc !== "function" || gcTimer) return;
  gcTimer = setInterval(() => {
    const rss = process.memoryUsage.rss() / 1_048_576;
    if (rss > MAX_RSS_MB) {
      global.gc?.();
      log.warn(`GC ejecutado (${rss.toFixed(1)} MB)`);
    }
  }, GC_INTERVAL_MS);
  gcTimer.unref();
}

function dispatch(sock: WASocket, msg: WAMessage): void {
  if (closing || !commandsReady || !msg?.message) return;
  if (socket !== sock) socket = sock;

  handle(sock, msg).catch((err) => {
    log.error("Error procesando mensaje:", err);
  });
}

async function start(): Promise<void> {
  console.clear();
  console.log(`\n${banner}\n`);

  const t0 = performance.now();
  log.info(`Iniciando ${settings.name} y socket de WhatsApp...`);

  const [, sock] = await Promise.all([
    loadCommands().then(() => {
      commandsReady = true;
    }),
    startClient(dispatch)
  ]);

  socket = sock;
  const elapsed = (performance.now() - t0).toFixed(2);

  startMemoryGuard();
  log.ok(`Motor activo en ${pink.bold(`${elapsed}ms`)}`);

  const notifyChat = process.env.ARLETTE_NOTIFY_CHAT;
  if (notifyChat) {
    delete process.env.ARLETTE_NOTIFY_CHAT;
    try {
      await sock.sendMessage(notifyChat, { text: "✅ Reinicio completado: el bot volvió a conectarse y está activo." });
    } catch (err) {
      log.error("No se pudo enviar la confirmación de reinicio:", err);
    }
  }
}

async function stop(signal: string, exitCode = 0): Promise<void> {
  if (closing) return;
  closing = true;

  if (gcTimer) {
    clearInterval(gcTimer);
    gcTimer = null;
  }

  console.log("");
  log.warn(`Señal ${signal} recibida. Deteniendo motor...`);

  const forceExit = setTimeout(() => {
    log.error("Timeout al cerrar. Forzando salida.");
    process.exit(exitCode || 1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    await db.flush();
    log.ok("Base de datos guardada.");
  } catch (err) {
    log.error("Error al guardar la base de datos:", err);
  }

  try {
    socket?.end(undefined);
  } catch {}

  clearTimeout(forceExit);
  process.exit(exitCode);
}

process.on("SIGINT", () => void stop("SIGINT", 0));
process.on("SIGTERM", () => void stop("SIGTERM", 0));

process.on("uncaughtException", (err) => {
  log.error("Excepción no capturada:", err);
  void stop("uncaughtException", 1);
});

process.on("unhandledRejection", (reason) => {
  log.error("Promesa rechazada sin manejar:", reason);
});

start().catch((err) => {
  log.error("Error fatal en arranque:", err);
  process.exit(1);
});
}
