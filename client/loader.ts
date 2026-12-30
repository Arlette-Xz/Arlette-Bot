import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import chalk from "chalk";
import type { Command } from "#context";

interface CacheEntry {
  cmd: Command;
  triggers: string[];
  mtimeMs: number;
}

export const commands = new Map<string, Command>();
export const commandTable: Record<string, Command> = Object.create(null);
export const registry = new Map<string, CacheEntry>();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const pink = chalk.magentaBright;
const softPink = chalk.magenta;
const white = chalk.white;
const boldWhite = chalk.whiteBright.bold;
const errPink = chalk.redBright;

const log = {
  info: (msg: string) => console.log(`${pink.bold("[✦]")} ${white(msg)}`),
  reload: (file: string, ms: string) =>
    console.log(`${softPink.bold("[↻]")} ${boldWhite(file)} ${pink(`(${ms}ms)`)}`),
  warn: (msg: string) => console.log(`${pink.bold("[!]")} ${softPink(msg)}`),
  err: (file: string, reason: string) =>
    console.error(`${errPink.bold("[×]")} ${white(`${file}:`)} ${softPink(reason)}`)
};

let watcherStarted = false;

export function getCommand(name: string): Command | undefined {
  return commandTable[name];
}

function resolveCommandsDir(): string | null {
  const candidates = [ROOT_DIR, process.cwd()];
  let fallback: string | null = null;

  for (const base of candidates) {
    if (!fs.existsSync(base)) continue;
    const items = fs.readdirSync(base, { withFileTypes: true });
    for (const item of items) {
      if (!item.isDirectory()) continue;
      const clean = item.name.replace(/[\u200B-\u200D\uFEFF]/g, "").trim().toLowerCase();
      if (clean === "commands" || clean === "comandos" || clean === "plugins") {
        const fullDir = path.join(base, item.name);
        if (fs.readdirSync(fullDir).length > 0) return fullDir;
        if (!fallback) fallback = fullDir;
      }
    }
  }

  return fallback;
}

async function walk(dir: string): Promise<string[]> {
  if (!fs.existsSync(dir)) return [];
  const entries = await fsp.readdir(dir, { withFileTypes: true });

  const nested = await Promise.all(
    entries.map((entry) => {
      const cleanName = entry.name.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(fullPath);
      if ((cleanName.endsWith(".ts") || cleanName.endsWith(".js")) && !cleanName.endsWith(".d.ts")) {
        return Promise.resolve([fullPath]);
      }
      return Promise.resolve([]);
    })
  );

  return nested.flat();
}

function purgeEntry(filePath: string): void {
  const prev = registry.get(filePath);
  if (!prev) return;

  for (let i = 0; i < prev.triggers.length; i++) {
    const key = prev.triggers[i];
    if (commandTable[key] === prev.cmd) {
      delete commandTable[key];
      commands.delete(key);
    }
  }
  registry.delete(filePath);
}

function validateCommand(mod: any): { valid: true; cmd: Command } | { valid: false; reason: string } {
  const cmd = mod?.default;
  if (!cmd || typeof cmd !== "object") {
    return { valid: false, reason: "Falta 'export default { ... }'" };
  }
  if (!Array.isArray(cmd.command) || cmd.command.length === 0) {
    return { valid: false, reason: "Propiedad 'command' debe ser un array ej: ['p', 'ping']" };
  }
  if (typeof cmd.execute !== "function") {
    return { valid: false, reason: "Falta la función 'execute(ctx)'" };
  }
  return { valid: true, cmd };
}

export async function loadFile(filePath: string, isReload = false, force = false): Promise<boolean> {
  const relPath = path.relative(ROOT_DIR, filePath);
  const t0 = performance.now();

  try {
    const stat = await fsp.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) {
      purgeEntry(filePath);
      if (isReload) log.warn(`Archivo removido de caché: ${relPath}`);
      return false;
    }

    const prev = registry.get(filePath);
    if (isReload && !force && prev && prev.mtimeMs === stat.mtimeMs) return true;

    const baseUrl = pathToFileURL(filePath).href;
    const mod = await import(isReload || force ? `${baseUrl}?v=${Date.now()}` : baseUrl);
    const check = validateCommand(mod);

    if ("reason" in check) {
      log.err(relPath, check.reason);
      return false;
    }

    purgeEntry(filePath);

    const { cmd } = check;
    const triggers = cmd.command.map((c) => String(c).trim().toLowerCase()).filter(Boolean);

    for (let i = 0; i < triggers.length; i++) {
      const key = triggers[i];
      if (commandTable[key]) {
        log.warn(`Colisión de comando '${key}' en ${relPath}`);
      }
      commandTable[key] = cmd;
      commands.set(key, cmd);
    }

    registry.set(filePath, {
      cmd,
      triggers,
      mtimeMs: stat.mtimeMs
    });

    if (isReload) {
      log.reload(relPath, (performance.now() - t0).toFixed(2));
    }

    return true;
  } catch (err: any) {
    log.err(relPath, err?.message || "Error al importar el módulo");
    return false;
  }
}

export async function loadCommands(isReload = false): Promise<void> {
  const dir = resolveCommandsDir();
  if (!dir) {
    log.warn("No se encontró ninguna carpeta de comandos.");
    return;
  }

  const t0 = performance.now();
  const files = await walk(dir);
  await Promise.all(files.map((file) => loadFile(file, isReload, isReload)));
  const elapsed = (performance.now() - t0).toFixed(1);

  if (!watcherStarted) {
    watcherStarted = true;
    startWatcher(dir, elapsed);
  }
}

function startWatcher(dir: string, loadMs: string): void {
  const queue = new Set<string>();
  let timer: NodeJS.Timeout | null = null;

  const scheduleFlush = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      timer = null;
      const batch = Array.from(queue);
      queue.clear();
      await Promise.all(batch.map((file) => loadFile(file, true)));
    }, 200);
    timer.unref();
  };

  try {
    fs.watch(dir, { recursive: true, persistent: false }, (_event, filename) => {
      if (!filename || (!filename.endsWith(".ts") && !filename.endsWith(".js")) || filename.endsWith(".d.ts")) {
        return;
      }
      queue.add(path.join(dir, filename));
      scheduleFlush();
    });

    log.info(
      `${pink.bold(String(registry.size))} comandos precargados ${white("·")} ${softPink.bold(String(commands.size))} alias ${white("·")} ${pink(`${loadMs}ms`)} ${white("·")} Hot-Reload activo`
    );
  } catch {
    log.warn("fs.watch recursivo no soportado; Hot-Reload desactivado.");
  }
}
