import chalk from "chalk";
import type { WASocket, proto, GroupMetadata, GroupParticipant } from "baileys";
import type { Context } from "#context";
import { getCommand } from "#loader";
import { getCachedGroupMetadata } from "#client";
import {
  unwrapMessage,
  getCachedContentType,
  extractMessageBody,
  UserJid,
  normalizeNumber,
  cleanDeviceSuffix,
  decodeJid,
  lidCache,
  syncGroupMetadataToHelper
} from "#helper";
import { logMessage } from "#logger";
import { db } from "#db";
import { settings } from "#settings";

const ownerSet = new Set(settings.owners.map(normalizeNumber));
if (settings.dev) ownerSet.add(normalizeNumber(settings.dev));

const prefixes = settings.prefix;
const MAX_SUBJECTS = 500;
const inFlightMeta = new Map<string, Promise<GroupMetadata | null>>();
const subjects = new Map<string, string>();
const WS_SPLIT = /\s+/;
const EMPTY_ADMIN = Object.freeze({
  isUserAdmin: false,
  isBotAdmin: false,
  isSuperAdmin: false,
  superAdminJid: null as string | null,
  metadata: null as GroupMetadata | null
});

const pink = chalk.magentaBright;
const white = chalk.white;

function setSubject(jid: string, name: string): void {
  if (subjects.size >= MAX_SUBJECTS && !subjects.has(jid)) {
    const oldest = subjects.keys().next().value;
    if (oldest) subjects.delete(oldest);
  }
  subjects.set(jid, name);
}

function fetchGroupMeta(sock: WASocket, jid: string): Promise<GroupMetadata | null> {
  const pending = inFlightMeta.get(jid);
  if (pending) return pending;

  const task = getCachedGroupMetadata(sock, jid)
    .then((meta) => {
      if (meta) {
        if (meta.subject) setSubject(jid, meta.subject);
        syncGroupMetadataToHelper(jid, meta);
      }
      return meta;
    })
    .catch(() => null)
    .finally(() => {
      inFlightMeta.delete(jid);
    });

  inFlightMeta.set(jid, task);
  return task;
}

function getAdmins(participants: GroupParticipant[] = []): { admins: Set<string>; superAdmin: string | null } {
  const admins = new Set<string>();
  let superAdmin: string | null = null;

  for (let i = 0; i < participants.length; i++) {
    const p = participants[i] as Record<string, any> | undefined;
    if (!p || (p.admin !== "admin" && p.admin !== "superadmin")) continue;

    if (p.id) {
      const id = decodeJid(p.id);
      admins.add(id);
      if (p.admin === "superadmin" && !superAdmin) {
        superAdmin = decodeJid(cleanDeviceSuffix(p.id));
      }
    }
    if (p.lid) admins.add(decodeJid(p.lid));

    const pn = p.phoneNumber || p.phone || p.pn;
    if (typeof pn === "string" && pn.length > 0) {
      admins.add(decodeJid(pn.includes("@") ? pn : `${pn}@s.whatsapp.net`));
    }
  }

  return { admins, superAdmin };
}

async function resolveAdmin(
  sock: WASocket,
  chat: string,
  sender: string,
  existingMeta: GroupMetadata | null = null
) {
  if (!chat.endsWith("@g.us")) return EMPTY_ADMIN;

  const metadata = existingMeta || (await fetchGroupMeta(sock, chat));
  if (!metadata || !Array.isArray(metadata.participants)) return EMPTY_ADMIN;

  const { admins, superAdmin } = getAdmins(metadata.participants);
  const rawBotId = sock.user?.id;
  const botId = rawBotId ? decodeJid(cleanDeviceSuffix(rawBotId)) : "";
  const rawBotLid = (sock.user as { lid?: string } | undefined)?.lid;
  const botLid = rawBotLid ? decodeJid(cleanDeviceSuffix(rawBotLid)) : null;

  const target = decodeJid(cleanDeviceSuffix(sender));
  const cachedPn = target.endsWith("@lid") ? lidCache.get(target) : undefined;
  const targetPn = cachedPn && !cachedPn.endsWith("@lid") ? decodeJid(cleanDeviceSuffix(cachedPn)) : null;

  const isUserAdmin = admins.has(target) || (targetPn !== null && admins.has(targetPn));
  const isBotAdmin = (botId !== "" && admins.has(botId)) || (botLid !== null && admins.has(botLid));
  const isSuperAdmin = superAdmin !== null && (superAdmin === target || (targetPn !== null && superAdmin === targetPn));

  return { isUserAdmin, isBotAdmin, isSuperAdmin, superAdminJid: superAdmin, metadata };
}

function isSenderOwner(rawSender: string, resolvedPn: string | undefined, isFromMe: boolean): boolean {
  if (isFromMe) return true;
  if (resolvedPn && ownerSet.has(normalizeNumber(resolvedPn))) return true;
  return ownerSet.has(normalizeNumber(rawSender));
}

function cacheLidPair(primary: string, alt: string): void {
  const a = cleanDeviceSuffix(primary);
  const b = cleanDeviceSuffix(alt);
  if (
    (a.endsWith("@lid") && b.endsWith("@s.whatsapp.net")) ||
    (a.endsWith("@s.whatsapp.net") && b.endsWith("@lid"))
  ) {
    lidCache.set(a, b);
    lidCache.set(b, a);
  }
}

export async function handle(client: WASocket, msg: proto.IWebMessageInfo): Promise<void> {
  if (!msg?.key || !msg.message) return;

  const raw = unwrapMessage(msg.message);
  if (!raw) return;

  const chat = msg.key.remoteJid;
  if (!chat || !chat.endsWith("@g.us")) return;

  const isFromMe = Boolean(msg.key.fromMe);
  const rawSender = isFromMe ? cleanDeviceSuffix(client.user?.id || "") : msg.key.participant || "";
  if (!rawSender) return;

  const altSender = (msg.key as { participantAlt?: string }).participantAlt;
  if (altSender) cacheLidPair(rawSender, altSender);

  const contentType = getCachedContentType(raw);
  const content = contentType ? (raw as Record<string, any>)[contentType] : undefined;
  const text = extractMessageBody(raw, content).trim();
  if (!text) return;

  let prefix = "";
  for (let i = 0; i < prefixes.length; i++) {
    if (text.startsWith(prefixes[i])) {
      prefix = prefixes[i];
      break;
    }
  }
  if (!prefix) return;

  const rest = text.slice(prefix.length).trimStart();
  if (!rest) return;

  const spaceIdx = rest.search(WS_SPLIT);
  const cmdName = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toLowerCase();
  if (!cmdName) return;

  const cmd = getCommand(cmdName);
  if (!cmd) return;

  const needsAdmin = Boolean(cmd.admin || cmd.botadm);
  const [resolved, admin] = await Promise.all([
    UserJid(client, chat, rawSender),
    needsAdmin ? resolveAdmin(client, chat, rawSender) : Promise.resolve(EMPTY_ADMIN)
  ]);

  const isOwner = isSenderOwner(rawSender, resolved.pn, isFromMe);
  const sender = resolved.number;
  const senderJid = resolved.pn || `${sender}@s.whatsapp.net`;
  const pushName = msg.pushName || "Usuario";

  const user = db.getUser(senderJid, {
    number: sender,
    lid: resolved.lid,
    pushName
  });

  if (user.banned && !isOwner) return;

  const reply = (replyText: string): Promise<void> =>
    client.sendMessage(chat, { text: replyText }, { quoted: msg }).then(
      () => undefined,
      () => undefined
    );

  if (cmd.owner && !isOwner) {
    return reply("🎀 Este comando solo puede ser usado por la creadora del bot.");
  }
  if (cmd.admin && !admin.isUserAdmin && !isOwner) {
    return reply("🌸 Necesitas ser administrador del grupo para usar este comando.");
  }
  if (cmd.botadm && !admin.isBotAdmin) {
    return reply("🧸 Necesito ser administrador del grupo para ejecutar esto.");
  }

  const groupData = db.getGroup(chat, admin.metadata?.subject || subjects.get(chat));
  const groupName = admin.metadata?.subject || subjects.get(chat) || groupData.name || "Grupo";
  const mainCmd = cmd.command?.[0] || cmdName;

  setImmediate(() => {
    db.recordCommandUsage({
      userId: senderJid,
      number: sender,
      lid: resolved.lid,
      pushName,
      groupId: chat,
      groupName,
      commandName: mainCmd
    });

    logMessage({
      botName: settings.name,
      me: normalizeNumber(client.user?.id || "") || settings.dev,
      chatName: groupName,
      pushName,
      sender,
      isGroup: true,
      isCommand: true,
      isSelf: isFromMe,
      m: { type: contentType, body: text }
    });
  });

  const rawArgs = spaceIdx === -1 ? "" : rest.slice(spaceIdx).trim();
  const args = rawArgs ? rawArgs.split(WS_SPLIT) : [];

  const melody: Context = {
    client,
    msg,
    chat,
    sender,
    senderJid,
    commandName: cmdName,
    args,
    text: rawArgs,
    prefix,
    isOwner,
    isAdmin: admin.isUserAdmin,
    isBotAdmin: admin.isBotAdmin,
    groupMetadata: admin.metadata as GroupMetadata,
    user,
    group: groupData,
    settings,
    reply,
    replyBanner: (caption: string, url: string): Promise<void> =>
      client.sendMessage(chat, { image: { url }, caption }, { quoted: msg }).then(
        () => undefined,
        () => undefined
      )
  };

  try {
    const run = (cmd as { execute?: (m: Context) => Promise<void> | void }).execute;
    if (typeof run === "function") {
      await run(melody);
    }
  } catch (err) {
    console.error(`${pink.bold("[×]")} ${white(`Fallo en ${cmdName}:`)}`, err);
  }
}
