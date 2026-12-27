import type { WASocket } from "baileys";
import { db } from "#db";
import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { getCachedGroupMetadata } from "#client";

export const DEFAULT_ALERT_IMAGE = "https://cdn.ryuzei.xyz/files/3804il4b.jpeg";

export interface GroupAlertConfig {
  welcome: boolean;
  bye: boolean;
  alerts: boolean;
  welcomeText: string;
  byeText: string;
}

const DEFAULT_WELCOME =
  "🌸 ¡Bienvenid@ *@user* a *@group*!\n" +
  "⏰ Hora: @time\n" +
  "📜 Descripción:\n@desc";

const DEFAULT_BYE =
  "🌷 *@user* ha salido de *@group*.\n" +
  "⏰ Hora: @time";

const alertCache = new Map<string, GroupAlertConfig>();
const groupEventQueues = new Map<string, Promise<void>>();
const lastAnnounceState = new Map<string, boolean>();
let tableReady = false;

function ensureAlertTable(): void {
  if (tableReady) return;
  const eng = (db as any).__engine;
  if (eng && typeof eng.exec === "function") {
    eng.exec(`
      CREATE TABLE IF NOT EXISTS group_alerts (
        chatId TEXT PRIMARY KEY,
        welcome INTEGER NOT NULL DEFAULT 1,
        bye INTEGER NOT NULL DEFAULT 1,
        alerts INTEGER NOT NULL DEFAULT 1,
        welcomeText TEXT NOT NULL DEFAULT '',
        byeText TEXT NOT NULL DEFAULT '',
        updatedAt INTEGER NOT NULL
      );
    `);

    try {
      const cols = eng
        .prepare("PRAGMA table_info(group_alerts)")
        .all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === "alerts")) {
        eng.exec("ALTER TABLE group_alerts ADD COLUMN alerts INTEGER NOT NULL DEFAULT 1");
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
    welcome: true,
    bye: true,
    alerts: true,
    welcomeText: DEFAULT_WELCOME,
    byeText: DEFAULT_BYE
  };

  if (eng && typeof eng.prepare === "function") {
    try {
      const row = eng
        .prepare("SELECT welcome, bye, alerts, welcomeText, byeText FROM group_alerts WHERE chatId = ?")
        .get(chatId) as
        | { welcome?: number; bye?: number; alerts?: number; welcomeText?: string; byeText?: string }
        | undefined;

      if (row) {
        config = {
          welcome: row.welcome !== 0,
          bye: row.bye !== 0,
          alerts: row.alerts !== 0,
          welcomeText: row.welcomeText && row.welcomeText.trim() ? row.welcomeText : DEFAULT_WELCOME,
          byeText: row.byeText && row.byeText.trim() ? row.byeText : DEFAULT_BYE
        };
      }
    } catch {}
  }

  alertCache.set(chatId, config);
  return config;
}

export function saveGroupAlertConfig(chatId: string, partial: Partial<GroupAlertConfig>): GroupAlertConfig {
  const current = getGroupAlertConfig(chatId);
  const next: GroupAlertConfig = {
    welcome: partial.welcome ?? current.welcome,
    bye: partial.bye ?? current.bye,
    alerts: partial.alerts ?? current.alerts,
    welcomeText: partial.welcomeText !== undefined ? partial.welcomeText : current.welcomeText,
    byeText: partial.byeText !== undefined ? partial.byeText : current.byeText
  };

  alertCache.set(chatId, next);
  ensureAlertTable();
  const eng = (db as any).__engine;
  if (eng && typeof eng.prepare === "function") {
    try {
      eng
        .prepare(`
          INSERT INTO group_alerts (chatId, welcome, bye, alerts, welcomeText, byeText, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(chatId) DO UPDATE SET
            welcome = excluded.welcome,
            bye = excluded.bye,
            alerts = excluded.alerts,
            welcomeText = excluded.welcomeText,
            byeText = excluded.byeText,
            updatedAt = excluded.updatedAt
        `)
        .run(
          chatId,
          next.welcome ? 1 : 0,
          next.bye ? 1 : 0,
          next.alerts ? 1 : 0,
          next.welcomeText,
          next.byeText,
          Date.now()
        );
    } catch {}
  }
  return next;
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

export function renderAlertTemplate(
  template: string,
  vars: { userTag: string; groupName: string; desc: string; time?: string }
): string {
  const timeStr = vars.time || formatCurrentTime();
  return template
    .replace(/@user/gi, vars.userTag)
    .replace(/@group/gi, vars.groupName)
    .replace(/@desc/gi, vars.desc)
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

    let groupName = "este grupo";
    let desc = "Sin descripción";
    let allMemberJids: string[] = [];
    try {
      const meta = await getCachedGroupMetadata(sock, chatId);
      if (meta?.subject) groupName = meta.subject;
      if (meta?.desc && meta.desc.trim()) desc = meta.desc.trim();
      if (Array.isArray(meta?.participants)) {
        allMemberJids = meta.participants
          .map((p: any) => extractJidString(p?.id || p))
          .filter(Boolean);
      }
    } catch {}

    const timeStr = formatCurrentTime();

    if (action === "add" || action === "remove") {
      const template = action === "add" ? config.welcomeText : config.byeText;
      for (let i = 0; i < participants.length; i++) {
        try {
          const { jid, tag } = await resolveParticipantTag(sock, chatId, participants[i]);
          const caption = renderAlertTemplate(template, {
            userTag: tag,
            groupName,
            desc,
            time: timeStr
          });

          if (action === "add") {
            const imageUrl = await resolveAlertImageUrl(sock, chatId, jid);
            await sock.sendMessage(chatId, {
              image: { url: imageUrl },
              caption,
              mentions: jid ? [jid] : []
            });
          } else {
            await sock.sendMessage(chatId, {
              text: caption,
              mentions: jid ? [jid] : []
            });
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
          ? `👑 ${actorTag.tag} le dio admin a ${targetsText}.`
          : `👑 Le dieron admin a ${targetsText}.`
        : actorTag
          ? `⚠️ ${actorTag.tag} le quitó admin a ${targetsText}.`
          : `⚠️ Le quitaron admin a ${targetsText}.`;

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
      const actorTag = actorJidStr
        ? await resolveParticipantTag(sock, chatId, actorJidStr)
        : null;
      const text = u.announce
        ? actorTag
          ? `🔒 ${actorTag.tag} cerró el grupo.`
          : `🔒 El grupo se cerró.`
        : actorTag
          ? `🔓 ${actorTag.tag} abrió el grupo.`
          : `🔓 El grupo se abrió.`;

      try {
        await sock.sendMessage(chatId, {
          text,
          mentions: actorTag?.jid ? [actorTag.jid] : []
        });
      } catch (err) {
        console.error("[alerts] error enviando alerta de grupo:", err);
      }
    });
  }
}
