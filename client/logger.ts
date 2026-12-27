import chalk from "chalk";

const originalStdoutWrite = process.stdout.write.bind(process.stdout);
const originalStderrWrite = process.stderr.write.bind(process.stderr);

const NOISE_PATTERNS = [
  "Closing open session",
  "Closing session",
  "SessionEntry",
  "ephemeralKeyPair",
  "currentRatchet",
  "prekey bundle",
  "chainKey",
  "registrationId",
  "bad-mac",
  "Bad MAC",
  "Failed to decrypt",
  "Session error",
  "Error: bad-mac",
  "Decrypted message with closed session"
];

function isNoise(str: string): boolean {
  for (let i = 0; i < NOISE_PATTERNS.length; i++) {
    if (str.includes(NOISE_PATTERNS[i])) return true;
  }
  return false;
}

const createFilteredWrite =
  (writer: typeof process.stdout.write) =>
  (chunk: any, encoding?: any, callback?: any): boolean => {
    const str = typeof chunk === "string" ? chunk : chunk?.toString("utf8") || "";
    if (str && isNoise(str)) {
      if (typeof encoding === "function") encoding();
      else if (typeof callback === "function") callback();
      return true;
    }
    return writer(chunk, encoding, callback);
  };

process.stdout.write = createFilteredWrite(originalStdoutWrite);
process.stderr.write = createFilteredWrite(originalStderrWrite);

process.on("uncaughtException", () => {});
process.on("unhandledRejection", () => {});
process.on("uncaughtExceptionMonitor", () => {});

const TYPE_LABELS: Record<string, string> = {
  conversation: "Texto",
  extendedTextMessage: "Texto",
  imageMessage: "Imagen",
  videoMessage: "Video",
  stickerMessage: "Sticker",
  audioMessage: "Audio",
  documentMessage: "Documento",
  documentWithCaptionMessage: "Documento",
  ptvMessage: "Video Circular",
  contactMessage: "Contacto",
  contactsArrayMessage: "Contactos",
  locationMessage: "Ubicación",
  liveLocationMessage: "Ubicación en vivo",
  pollCreationMessage: "Encuesta",
  pollCreationMessageV2: "Encuesta",
  pollCreationMessageV3: "Encuesta",
  reactionMessage: "Reacción"
};

const MEDIA_TYPES = new Set([
  "imageMessage",
  "videoMessage",
  "stickerMessage",
  "audioMessage",
  "documentMessage",
  "documentWithCaptionMessage",
  "ptvMessage"
]);

const pink = chalk.magentaBright;
const softPink = chalk.magenta;
const white = chalk.white;
const boldWhite = chalk.whiteBright.bold;
const errPink = chalk.redBright;
const muted = chalk.gray;

export interface LogMessageParams {
  botName: string;
  me: string;
  chatName: string;
  pushName: string;
  sender: string;
  isGroup?: boolean;
  isCommand?: boolean;
  isSelf?: boolean;
  m: {
    type?: string;
    body?: string;
  };
}

export function logMessage({
  botName,
  me,
  m,
  chatName,
  pushName,
  sender,
  isGroup = true,
  isSelf = false
}: LogMessageParams): void {
  const date = new Date().toLocaleTimeString("es-MX", { hour12: false });
  const rawType = m.type || "conversation";
  const typeLabel = TYPE_LABELS[rawType] || "Texto";
  const rawBody = m.body || "";
  const content = MEDIA_TYPES.has(rawType)
    ? `[${typeLabel}] ${rawBody}`.trim()
    : rawBody || "[Sin texto]";

  const selfBadge = isSelf ? ` ${pink.bold("[Propio]")}` : "";

  console.log(
    `${pink.bold("╭──────────────────────────────···")}${selfBadge}\n` +
      `${pink.bold("│")} ${pink("Bot:")}     ${boldWhite(me)} ${muted("·")} ${white(botName)}\n` +
      `${pink.bold("│")} ${pink("Hora:")}    ${white(date)}\n` +
      `${pink.bold("│")} ${pink("Chat:")}    ${white(isGroup ? `Grupal · ${chatName}` : `Privado · ${chatName}`)}\n` +
      `${pink.bold("│")} ${pink("Tipo:")}    ${white(typeLabel)}\n` +
      `${pink.bold("│")} ${pink("Usuario:")} ${white(pushName)} ${muted(`(${sender})`)}\n` +
      `${pink.bold("╰───────────────────────···")}\n` +
      `${pink.bold(`[${pushName}]`)} ${muted("›")} ${white(content)}\n`
  );
}

export const sysLog = {
  info: (tag: string, msg: string) => console.log(`${pink.bold(`[${tag}]`)} ${white(msg)}`),
  ok: (tag: string, msg: string) => console.log(`${softPink.bold(`[${tag}]`)} ${boldWhite(msg)}`),
  warn: (tag: string, msg: string) => console.log(`${pink.bold(`[${tag}]`)} ${softPink(msg)}`),
  err: (tag: string, msg: string) => console.log(`${errPink.bold(`[${tag}]`)} ${white(msg)}`)
};
