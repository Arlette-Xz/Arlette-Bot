import "#logger";
import chalk from "chalk";
import type { WASocket, proto } from "baileys";
import { settings } from "#settings";
import { startClient } from "#client";
import { loadCommands } from "#loader";
import { handle } from "#handler";
import { db } from "#db";
import { registerBot, setBotStatus } from "#subbots";
import { closeSubbots, recoverSubbots } from "#subbots-runtime";

const MAX_RSS_MB = 300;
const GC_INTERVAL_MS = 60_000;

let socket: WASocket | null = null;
let closing = false;
let gcTimer: NodeJS.Timeout | null = null;

const pink = chalk.magentaBright;
const softPink = chalk.magenta;
const white = chalk.white;
const boldWhite = chalk.whiteBright.bold;
const errPink = chalk.redBright;

const banner = pink([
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
].join("\n"));

const log = {
  info: (msg: string) => console.log(`${pink.bold("[✦]")} ${white(msg)}`),
  ok: (msg: string) => console.log(`${softPink.bold("[✓]")} ${boldWhite(msg)}`),
  warn: (msg: string) => console.log(`${pink.bold("[!]")} ${softPink(msg)}`),
  error: (msg: string, err?: unknown) => console.error(`${errPink.bold("[×]")} ${white(msg)}`, err ?? "")
};

function startMemoryGuard(): void {
  if (typeof global.gc !== "function") return;
  gcTimer = setInterval(() => {
    const rss = process.memoryUsage.rss() / 1048576;
    if (rss > MAX_RSS_MB) {
      global.gc?.();
      log.warn(`GC ejecutado (${rss.toFixed(1)} MB)`);
    }
  }, GC_INTERVAL_MS);
  gcTimer.unref();
}

function dispatch(sock: WASocket, msg: proto.IWebMessageInfo): void {
  if (closing) return;
  socket = sock;
  void handle(sock, msg);
}

async function start(): Promise<void> {
  console.clear();
  console.log(`\n${banner}\n`);

  const t0 = performance.now();

  log.info(`Iniciando ${settings.name} y socket de WhatsApp...`);
  const [, sock] = await Promise.all([
    loadCommands(),
    startClient(dispatch, {
      onStatus: (status, number) => {
        if (status === "online") registerBot(number, "principal", "online");
        else setBotStatus(number, status);
      }
    })
  ]);

  socket = sock;
  void recoverSubbots();
  const elapsed = (performance.now() - t0).toFixed(2);

  startMemoryGuard();
  log.ok(`Motor activo en ${pink.bold(`${elapsed}ms`)}`);
}

async function stop(signal: string): Promise<void> {
  if (closing) return;
  closing = true;

  if (gcTimer) clearInterval(gcTimer);
  console.log("");
  log.warn(`Señal ${signal} recibida. Deteniendo motor...`);

  try {
    await db.flush();
    log.ok("Base de datos guardada.");
  } catch (err) {
    log.error("Error al guardar la base de datos:", err);
  }

  socket?.end(undefined);
  closeSubbots();
  process.exit(0);
}

process.on("SIGINT", () => void stop("SIGINT"));
process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("uncaughtException", (err) => {
  log.error("Excepción no capturada:", err);
});
process.on("unhandledRejection", (reason) => {
  log.error("Promesa rechazada sin manejar:", reason);
});

start().catch((err) => {
  log.error("Error fatal en arranque:", err);
  process.exit(1);
});
