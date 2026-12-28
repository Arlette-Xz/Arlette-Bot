import crypto, { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import type { WASocket } from "baileys";
import { downloadContentFromMessage } from "baileys";
import { db } from "#db";
import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { getCachedGroupMetadata } from "#client";

export const DEFAULT_ALERT_IMAGE = "https://cdn.ryuzei.xyz/files/3804il4b.jpeg";
const FFMPEG_TIMEOUT_MS = 60_000;

export interface GroupAlertConfig {
  welcome: boolean;
  bye: boolean;
  alerts: boolean;
  welcomeText: string;
  byeText: string;
  welcomeCustom: boolean;
  byeCustom: boolean;
  welcomeAudioBase64: string;
  byeAudioBase64: string;
  welcomeAudioHash: string;
  byeAudioHash: string;
}

const DEFAULT_WELCOME =
  "⌗ 🌸 ׂ̼⃨ ⋮ *BIENVENIDA DEL GRUPO*\n\n" +
  "⃞̨࣪▒ 👤̨ᩧ 𝗨𝗌𝗎𝖺𝗋𝗂𝗈 : *@user*\n" +
  "⃞̨࣪▒ 🏡̨ᩧ 𝗚𝗋𝗎𝗉𝗈 : *@group*\n" +
  "⃞̨࣪▒ 👥̨ᩧ 𝗠𝗂𝖾𝗆𝖻𝗋𝗈𝗌 : *#@count*\n" +
  "⃞̨࣪▒ 📜̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : @desc";

const DEFAULT_BYE =
  "⌗ 🌷 ׂ̼⃨ ⋮ *DESPEDIDA DEL GRUPO*\n\n" +
  "⃞̨࣪▒ 👤̨ᩧ 𝗨𝗌𝗎𝖺𝗋𝗂𝗈 : *@user*\n" +
  "⃞̨࣪▒ 🏡̨ᩧ 𝗚𝗋𝗎𝗉𝗈 : *@group*\n" +
  "⃞̨࣪▒ 👥̨ᩧ 𝗠𝗂𝖾𝗆𝖻𝗋𝗈𝗌 : *#@count*\n" +
  "⃞̨࣪▒ 📜̨ᩧ 𝗗𝖾𝗌𝖼𝗋𝗂𝗉𝖼𝗂𝗈́𝗇 : @desc";

const alertCache = new Map<string, GroupAlertConfig>();
const groupEventQueues = new Map<string, Promise<void>>();
const lastAnnounceState = new Map<string, boolean>();
let tableReady = false;

function tempPath(ext: string): string {
  return path.join(tmpdir(), `arlette_alert_${randomBytes(6).toString("hex")}.${ext}`);
}

function toOggOpusFile(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        inputPath,
        "-c:a",
        "libopus",
        "-ac",
        "1",
        "-avoid_negative_ts",
        "make_zero",
        outputPath
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );

    let done = false;
    let stderr = "";
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill("SIGKILL");
      reject(new Error("ffmpeg tardó demasiado al convertir el audio"));
    }, FFMPEG_TIMEOUT_MS);
    timer.unref?.();

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString();
    });

    child.on("error", (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `ffmpeg falló (código ${code})`));
    });
  });
}

function ensureAlertTable(): void {
  if (tableReady) return;
  const eng = (db as any).__engine;
  if (eng && typeof eng.exec === "function") {
    eng.exec(`
      CREATE TABLE IF NOT EXISTS group_alerts (
        chatId TEXT PRIMARY KEY,
        welcome INTEGER NOT NULL DEFAULT 0,
        bye INTEGER NOT NULL DEFAULT 0,
        alerts INTEGER NOT NULL DEFAULT 0,
        welcomeText TEXT NOT NULL DEFAULT '',
        byeText TEXT NOT NULL DEFAULT '',
        welcomeCustom INTEGER NOT NULL DEFAULT 0,
        byeCustom INTEGER NOT NULL DEFAULT 0,
        welcomeAudioBase64 TEXT NOT NULL DEFAULT '',
        byeAudioBase64 TEXT NOT NULL DEFAULT '',
        welcomeAudioHash TEXT NOT NULL DEFAULT '',
        byeAudioHash TEXT NOT NULL DEFAULT '',
        updatedAt INTEGER NOT NULL
      );
    `);

    try {
      const cols = eng
        .prepare("PRAGMA table_info(group_alerts)")
        .all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === "alerts")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN alerts INTEGER NOT NULL DEFAULT 0");
      }
      if (!cols.some((c) => c.name === "welcomeCustom")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN welcomeCustom INTEGER NOT NULL DEFAULT 0");
      }
      if (!cols.some((c) => c.name === "byeCustom")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN byeCustom INTEGER NOT NULL DEFAULT 0");
      }
      if (!cols.some((c) => c.name === "welcomeAudioBase64")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN welcomeAudioBase64 TEXT NOT NULL DEFAULT ''");
      }
      if (!cols.some((c) => c.name === "byeAudioBase64")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN byeAudioBase64 TEXT NOT NULL DEFAULT ''");
      }
      if (!cols.some((c) => c.name === "welcomeAudioHash")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN welcomeAudioHash TEXT NOT NULL DEFAULT ''");
      }
      if (!cols.some((c) => c.name === "byeAudioHash")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN byeAudioHash TEXT NOT NULL DEFAULT ''");
      }
    } catch {}
  }
  tableReady = true;
}

export function getGroupAlertConfig(chatId: string): GroupAlertConfig {
  const cached = alertCache.get(chatId);
  if (cached) return cached;

  ensureAlertTable();
  const eng = (db as any).__engine;
  let config: GroupAlertConfig = {
    welcome: false,
    bye: false,
    alerts: false,
    welcomeText: DEFAULT_WELCOME,
    byeText: DEFAULT_BYE,
    welcomeCustom: false,
    byeCustom: false,
    welcomeAudioBase64: "",
    byeAudioBase64: "",
    welcomeAudioHash: "",
    byeAudioHash: ""
  };

  if (eng && typeof eng.prepare === "function") {
    try {
      const row = eng
        .prepare(
          "SELECT welcome, bye, alerts, welcomeText, byeText, welcomeCustom, byeCustom, welcomeAudioBase64, byeAudioBase64, welcomeAudioHash, byeAudioHash FROM group_alerts WHERE chatId = ?"
        )
        .get(chatId) as
        | {
            welcome?: number;
            bye?: number;
            alerts?: number;
            welcomeText?: string;
            byeText?: string;
            welcomeCustom?: number;
            byeCustom?: number;
            welcomeAudioBase64?: string;
            byeAudioBase64?: string;
            welcomeAudioHash?: string;
            byeAudioHash?: string;
          }
        | undefined;

      if (row) {
        const welcomeCustom = row.welcomeCustom === 1 && Boolean(row.welcomeText?.trim());
        const byeCustom = row.byeCustom === 1 && Boolean(row.byeText?.trim());

        config = {
          welcome: row.welcome === 1,
          bye: row.bye === 1,
          alerts: row.alerts === 1,
          welcomeCustom,
          byeCustom,
          welcomeText: welcomeCustom ? row.welcomeText!.trim() : DEFAULT_WELCOME,
          byeText: byeCustom ? row.byeText!.trim() : DEFAULT_BYE,
          welcomeAudioBase64: row.welcomeAudioBase64 || "",
          byeAudioBase64: row.byeAudioBase64 || "",
          welcomeAudioHash: row.welcomeAudioHash || "",
          byeAudioHash: row.byeAudioHash || ""
        };
      }
    } catch {}
  }

  alertCache.set(chatId, config);
  return config;
}

export function saveGroupAlertConfig(chatId: string, partial: Partial<GroupAlertConfig>): GroupAlertConfig {
  const current = getGroupAlertConfig(chatId);

  let dbWelcomeText = current.welcomeCustom ? current.welcomeText : "";
  let nextWelcomeCustom = current.welcomeCustom;
  if (partial.welcomeText !== undefined) {
    const trimmed = partial.welcomeText.trim();
    dbWelcomeText = trimmed;
    nextWelcomeCustom = Boolean(trimmed);
  }

  let dbByeText = current.byeCustom ? current.byeText : "";
  let nextByeCustom = current.byeCustom;
  if (partial.byeText !== undefined) {
    const trimmed = partial.byeText.trim();
    dbByeText = trimmed;
    nextByeCustom = Boolean(trimmed);
  }

  const next: GroupAlertConfig = {
    welcome: partial.welcome ?? current.welcome,
    bye: partial.bye ?? current.bye,
    alerts: partial.alerts ?? current.alerts,
    welcomeCustom: nextWelcomeCustom,
    byeCustom: nextByeCustom,
    welcomeText: nextWelcomeCustom ? dbWelcomeText : DEFAULT_WELCOME,
    byeText: nextByeCustom ? dbByeText : DEFAULT_BYE,
    welcomeAudioBase64:
      partial.welcomeAudioBase64 !== undefined ? partial.welcomeAudioBase64 : current.welcomeAudioBase64,
    byeAudioBase64:
      partial.byeAudioBase64 !== undefined ? partial.byeAudioBase64 : current.byeAudioBase64,
    welcomeAudioHash:
      partial.welcomeAudioHash !== undefined ? partial.welcomeAudioHash : current.welcomeAudioHash,
    byeAudioHash:
      partial.byeAudioHash !== undefined ? partial.byeAudioHash : current.byeAudioHash
  };

  alertCache.set(chatId, next);
  ensureAlertTable();
  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare(`
          INSERT INTO group_alerts (
            chatId, welcome, bye, alerts, welcomeText, byeText, welcomeCustom, byeCustom,
            welcomeAudioBase64, byeAudioBase64, welcomeAudioHash, byeAudioHash, updatedAt
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(chatId) DO UPDATE SET
            welcome = excluded.welcome,
            bye = excluded.bye,
            alerts = excluded.alerts,
            welcomeText = excluded.welcomeText,
            byeText = excluded.byeText,
            welcomeCustom = excluded.welcomeCustom,
            byeCustom = excluded.byeCustom,
            welcomeAudioBase64 = excluded.welcomeAudioBase64,
            byeAudioBase64 = excluded.byeAudioBase64,
            welcomeAudioHash = excluded.welcomeAudioHash,
            byeAudioHash = excluded.byeAudioHash,
            updatedAt = excluded.updatedAt
        `)
        .run(
          chatId,
          next.welcome ? 1 : 0,
          next.bye ? 1 : 0,
          next.alerts ? 1 : 0,
          dbWelcomeText,
          dbByeText,
          next.welcomeCustom ? 1 : 0,
          next.byeCustom ? 1 : 0,
          next.welcomeAudioBase64,
          next.byeAudioBase64,
          next.welcomeAudioHash,
          next.byeAudioHash,
          Date.now()
        );
    } catch {}
  }
  return next;
}

function cleanBase64(raw: string): string {
  const trimmed = raw.trim();
  const idx = trimmed.indexOf(",");
  return idx !== -1 ? trimmed.slice(idx + 1).trim() : trimmed;
}

export function computeAudioHash(base64Audio: string): string {
  const clean = cleanBase64(base64Audio);
  if (!clean) return "";
  return crypto.createHash("sha256").update(Buffer.from(clean, "base64")).digest("hex");
}

export async function extractAudioBase64FromMessage(msg: any): Promise<string> {
  const quotedAudio =
    msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.audioMessage;
  const directAudio = msg?.message?.audioMessage;
  const targetAudio = quotedAudio || directAudio;
  if (!targetAudio) return "";

  const stream = await downloadContentFromMessage(targetAudio, "audio");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("base64");
}

export async function updateAlertAudioFromContext(
  chatId: string,
  kind: "welcome" | "bye",
  params: { text?: string; msg?: any }
): Promise<"removed" | "saved" | "changed" | "missing"> {
  const arg = typeof params.text === "string" ? params.text.trim().toLowerCase() : "";
  const removeWords = new Set(["del", "delete", "borrar", "off", "clear", "quitar"]);
  const config = getGroupAlertConfig(chatId);

  const currentBase64 = kind === "welcome" ? config.welcomeAudioBase64 : config.byeAudioBase64;
  const currentHash =
    kind === "welcome"
      ? config.welcomeAudioHash || (currentBase64 ? computeAudioHash(currentBase64) : "")
      : config.byeAudioHash || (currentBase64 ? computeAudioHash(currentBase64) : "");

  if (removeWords.has(arg)) {
    saveGroupAlertConfig(
      chatId,
      kind === "welcome"
        ? { welcomeAudioBase64: "", welcomeAudioHash: "" }
        : { byeAudioBase64: "", byeAudioHash: "" }
    );
    return "removed";
  }

  let newBase64 = "";
  if (arg) {
    newBase64 = cleanBase64(params.text || "");
  } else {
    newBase64 = await extractAudioBase64FromMessage(params.msg);
  }

  if (!newBase64) {
    return "missing";
  }

  const newHash = computeAudioHash(newBase64);

  if (currentHash && newHash && currentHash === newHash) {
    saveGroupAlertConfig(
      chatId,
      kind === "welcome"
        ? { welcomeAudioBase64: "", welcomeAudioHash: "" }
        : { byeAudioBase64: "", byeAudioHash: "" }
    );
    return "removed";
  }

  const hadPrevious = Boolean(currentHash || currentBase64);
  saveGroupAlertConfig(
    chatId,
    kind === "welcome"
      ? { welcomeAudioBase64: newBase64, welcomeAudioHash: newHash }
      : { byeAudioBase64: newBase64, byeAudioHash: newHash }
  );

  return hadPrevious ? "changed" : "saved";
}

export function formatCurrentTime(): string {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).format(new Date());
  } catch {
    return new Date().toLocaleTimeString();
  }
}

export function formatCurrentDate(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear());
  return `${day}/${month}/${year}`;
}

function extractJidString(rawParticipant: any): string {
  if (typeof rawParticipant === "string") return rawParticipant.trim();
  if (rawParticipant && typeof rawParticipant === "object") {
    if (typeof rawParticipant.id === "string" && rawParticipant.id.trim()) {
      return rawParticipant.id.trim();
    }
    if (typeof rawParticipant.phoneNumber === "string" && rawParticipant.phoneNumber.trim()) {
      return rawParticipant.phoneNumber.trim();
    }
    if (typeof rawParticipant.lid === "string" && rawParticipant.lid.trim()) {
      return rawParticipant.lid.trim();
    }
    if (typeof rawParticipant.jid === "string" && rawParticipant.jid.trim()) {
      return rawParticipant.jid.trim();
    }
  }
  return "";
}

export async function resolveParticipantTag(
  sock: WASocket,
  chatId: string,
  participantRaw: any
): Promise<{ jid: string; tag: string }> {
  const participantJid = extractJidString(participantRaw);
  if (!participantJid) {
    return { jid: "", tag: "usuario" };
  }

  let targetJid = participantJid;
  try {
    const resolved = await UserJid(sock, chatId, participantJid);
    const candidateIsLid = isLidUser(participantJid);
    const resolvedPnIsKnown =
      Boolean(resolved?.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn!) !== normalizeNumber(participantJid));
    targetJid = resolvedPnIsKnown ? resolved.pn! : resolved?.lid || participantJid;
  } catch {}

  const num = normalizeNumber(targetJid);
  const fallbackName = participantJid.includes("@")
    ? participantJid.split("@")[0]
    : participantJid || "usuario";

  return {
    jid: targetJid,
    tag: num ? `@${num}` : fallbackName
  };
}

export async function resolveAlertImageUrl(
  sock: WASocket,
  chatId: string,
  userJid: string
): Promise<string> {
  try {
    if (userJid) {
      const userPic = await sock.profilePictureUrl(userJid, "image");
      if (userPic) return userPic;
    }
  } catch {}

  try {
    const groupPic = await sock.profilePictureUrl(chatId, "image");
    if (groupPic) return groupPic;
  } catch {}

  return DEFAULT_ALERT_IMAGE;
}

export async function sendAlertAudioIfConfigured(
  sock: WASocket,
  jid: string,
  base64Audio?: string
): Promise<void> {
  const b64 = typeof base64Audio === "string" ? cleanBase64(base64Audio) : "";
  if (!b64) return;

  let inFile = "";
  let outFile = "";
  try {
    const buffer = Buffer.from(b64, "base64");
    if (!buffer.length) return;

    inFile = tempPath("bin");
    outFile = tempPath("ogg");
    await fs.writeFile(inFile, buffer);
    await toOggOpusFile(inFile, outFile);

    sock
      .sendMessage(jid, {
        audio: {
          url: outFile
        },
        mimetype: "audio/ogg; codecs=opus"
      })
      .catch((err) => {
        console.error("[alerts] error enviando audio:", err);
      })
      .finally(() => {
        void fs.rm(inFile, { force: true }).catch(() => {});
        void fs.rm(outFile, { force: true }).catch(() => {});
      });
  } catch (err) {
    if (inFile) void fs.rm(inFile, { force: true }).catch(() => {});
    if (outFile) void fs.rm(outFile, { force: true }).catch(() => {});
    console.error("[alerts] error convirtiendo/enviando audio:", err);
  }
}

export function renderAlertTemplate(
  template: string,
  vars: { userTag: string; groupName: string; desc: string; count?: number; time?: string; date?: string }
): string {
  const timeStr = vars.time || formatCurrentTime();
  const dateStr = vars.date || formatCurrentDate();
  const countStr = typeof vars.count === "number" && Number.isFinite(vars.count) ? String(vars.count) : "0";
  return template
    .replace(/@user/gi, vars.userTag)
    .replace(/@group/gi, vars.groupName)
    .replace(/@desc/gi, vars.desc)
    .replace(/@count/gi, countStr)
    .replace(/@date/gi, dateStr)
    .replace(/@time/gi, timeStr);
}

async function enqueueGroupAlert(chatId: string, task: () => Promise<void>): Promise<void> {
  const prev = groupEventQueues.get(chatId) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(task)
    .finally(() => {
      if (groupEventQueues.get(chatId) === next) {
        groupEventQueues.delete(chatId);
      }
    });
  groupEventQueues.set(chatId, next);
  return next;
}

export function seedGroupAnnounceStates(groups: Record<string, any>): void {
  if (!groups || typeof groups !== "object") return;
  for (const [jid, meta] of Object.entries(groups)) {
    if (jid.endsWith("@g.us") && typeof meta?.announce === "boolean") {
      lastAnnounceState.set(jid, meta.announce);
    }
  }
}

export async function handleGroupParticipantsAlert(
  sock: WASocket,
  event: { id: string; participants: any[]; action: string; author?: any }
): Promise<void> {
  const chatId = event?.id;
  if (!chatId || !chatId.endsWith("@g.us")) return;

  const action = event.action;
  if (action !== "add" && action !== "remove" && action !== "promote" && action !== "demote") {
    return;
  }

  const participants = Array.isArray(event.participants)
    ? event.participants.map(extractJidString).filter(Boolean)
    : [];
  if (!participants.length) return;

  await enqueueGroupAlert(chatId, async () => {
    const config = getGroupAlertConfig(chatId);

    if (action === "add" && !config.welcome) return;
    if (action === "remove" && !config.bye) return;
    if ((action === "promote" || action === "demote") && !config.alerts) return;

    let groupName = "Grupo";
    let desc = "No le pusieron ni madres de descripción 🙄";
    let allMemberJids: string[] = [];
    let memberCount = 0;
    try {
      let meta = await getCachedGroupMetadata(sock, chatId);
      if (!meta || !Array.isArray(meta.participants) || meta.participants.length === 0) {
        meta = await sock.groupMetadata(chatId);
      }
      if (meta?.subject) groupName = meta.subject;
      if (meta?.desc && meta.desc.trim()) desc = meta.desc.trim();
      if (Array.isArray(meta?.participants)) {
        allMemberJids = meta.participants
          .map((p: any) => extractJidString(p?.id || p))
          .filter(Boolean);
        memberCount = allMemberJids.length;
      }
    } catch {}

    const timeStr = formatCurrentTime();
    const dateStr = formatCurrentDate();

    if (action === "add" || action === "remove") {
      const isAdd = action === "add";
      const template = isAdd ? config.welcomeText : config.byeText;
      const audioB64 = isAdd ? config.welcomeAudioBase64 : config.byeAudioBase64;

      const eventNums = participants.map((p) => normalizeNumber(p)).filter(Boolean);
      const cachedNums = new Set(allMemberJids.map((id) => normalizeNumber(id)).filter(Boolean));
      if (isAdd) {
        for (const num of eventNums) {
          if (!cachedNums.has(num)) memberCount += 1;
        }
      } else {
        for (const num of eventNums) {
          if (cachedNums.has(num)) memberCount = Math.max(0, memberCount - 1);
        }
      }

      for (let i = 0; i < participants.length; i++) {
        try {
          const { jid, tag } = await resolveParticipantTag(sock, chatId, participants[i]);
          const caption = renderAlertTemplate(template, {
            userTag: tag,
            groupName,
            desc,
            count: memberCount,
            time: timeStr,
            date: dateStr
          });

          const imageUrl = await resolveAlertImageUrl(sock, chatId, jid);
          await sock.sendMessage(chatId, {
            image: { url: imageUrl },
            caption,
            mentions: jid ? [jid] : []
          });

          if (audioB64) {
            await sendAlertAudioIfConfigured(sock, chatId, audioB64);
          }
        } catch (err) {
          console.error("[alerts] error enviando bienvenida/despedida:", err);
        }
      }
      return;
    }

    const actorJidStr = extractJidString(event.author);
    const actorTag = actorJidStr
      ? await resolveParticipantTag(sock, chatId, actorJidStr)
      : null;

    const targetInfos = await Promise.all(
      participants.map((p) => resolveParticipantTag(sock, chatId, p))
    );

    const mentionSet = new Set<string>(allMemberJids);
    if (actorTag?.jid) mentionSet.add(actorTag.jid);
    for (let i = 0; i < targetInfos.length; i++) {
      if (targetInfos[i]?.jid) mentionSet.add(targetInfos[i].jid);
    }

    const targetsText = targetInfos.map((t) => t.tag).join(", ");
    const text =
      action === "promote"
        ? actorTag
          ? `「✎」 *${targetsText}* ha sido promovido a Administrador por *${actorTag.tag}.*`
          : `「✎」 *${targetsText}* ha sido promovido a Administrador.`
        : actorTag
          ? `「✎」 *${targetsText}* ha sido degradado de Administrador por *${actorTag.tag}.*`
          : `「✎」 *${targetsText}* ha sido degradado de Administrador.`;

    try {
      await sock.sendMessage(chatId, {
        text,
        mentions: Array.from(mentionSet)
      });
    } catch (err) {
      console.error("[alerts] error enviando alerta de admin:", err);
    }
  });
}

export async function handleGroupUpdateAlert(
  sock: WASocket,
  updates: Array<{ id?: string; announce?: boolean; author?: any }>
): Promise<void> {
  if (!Array.isArray(updates) || !updates.length) return;

  for (let i = 0; i < updates.length; i++) {
    const u = updates[i];
    const chatId = u?.id;
    if (!chatId || !chatId.endsWith("@g.us")) continue;
    if (typeof u.announce !== "boolean") continue;

    const prevState = lastAnnounceState.get(chatId);
    lastAnnounceState.set(chatId, u.announce);

    if (prevState === undefined || prevState === u.announce) {
      continue;
    }

    await enqueueGroupAlert(chatId, async () => {
      const config = getGroupAlertConfig(chatId);
      if (!config.alerts) return;

      const actorJidStr = extractJidString(u.author);
      if (!actorJidStr) return;

      const actorTag = await resolveParticipantTag(sock, chatId, actorJidStr);
      const text = u.announce
        ? `「✎」 ${actorTag.tag} cambió los ajustes del grupo para permitir que solo los administradores puedan enviar mensajes al grupo.`
        : `「✎」 ${actorTag.tag} cambió los ajustes del grupo para permitir que todos los miembros puedan enviar mensajes al grupo.`;

      try {
        await sock.sendMessage(chatId, {
          text,
          mentions: actorTag.jid ? [actorTag.jid] : []
        });
      } catch (err) {
        console.error("[alerts] error enviando alerta de grupo:", err);
      }
    });
  }
}

export async function handleGroupStubAlert(
  sock: WASocket,
  msg: any
): Promise<void> {
  const chatId = msg?.key?.remoteJid;
  if (!chatId || !chatId.endsWith("@g.us")) return;

  const stubType = msg?.messageStubType;
  if (
    stubType !== 21 &&
    stubType !== 22 &&
    stubType !== 23 &&
    stubType !== 24 &&
    stubType !== 25 &&
    stubType !== 26
  ) {
    return;
  }

  await enqueueGroupAlert(chatId, async () => {
    const config = getGroupAlertConfig(chatId);
    if (!config.alerts) return;

    const actorRaw = msg?.key?.participant || msg?.participant || "";
    const actorTag = await resolveParticipantTag(sock, chatId, actorRaw);
    const param0 = msg?.messageStubParameters?.[0] ?? "";
    let texto = "";

    if (stubType === 21) {
      texto = `「✎」 ${actorTag.tag} cambió el nombre del grupo a *${param0}*`;
    } else if (stubType === 22) {
      texto = `「✎」 ${actorTag.tag} cambió el icono del grupo.`;
    } else if (stubType === 23) {
      texto = `「✎」 ${actorTag.tag} restableció el enlace del grupo.`;
    } else if (stubType === 24) {
      texto = `「✎」 ${actorTag.tag} cambió la descripción del grupo.`;
    } else if (stubType === 25) {
      texto = `「✎」 ${actorTag.tag} cambió los ajustes del grupo para permitir que ${param0 === "on" ? "solo admins" : "todos"} puedan configurar el grupo.`;
    } else if (stubType === 26) {
      texto = `「✎」 ${actorTag.tag} cambió los ajustes del grupo para permitir que ${param0 === "on" ? "solo los administradores puedan enviar mensajes al grupo." : "todos los miembros puedan enviar mensajes al grupo."}`;
    }

    if (!texto) return;

    try {
      await sock.sendMessage(chatId, {
        text: texto,
        mentions: actorTag.jid ? [actorTag.jid] : []
      });
    } catch (err) {
      console.error("[alerts] error enviando alerta de stub:", err);
    }
  });
}
