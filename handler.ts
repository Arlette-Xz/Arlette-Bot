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
import { isPrimaryForIncomingMessage } from "#subbots";

const ownerSet = new Set(settings.owners.map(normalizeNumber));
if (settings.dev) ownerSet.add(normalizeNumber(settings.dev));

const prefixes = settings.prefix;
const inFlightMeta = new Map<string, Promise<GroupMetadata | null>>();
const subjects = new Map<string, string>();
const WS_SPLIT = /\s+/;
const EMPTY_ADMIN = {
  isUserAdmin: false,
  isBotAdmin: false,
  isSuperAdmin: false,
  superAdminJid: null as string | null,
  metadata: null as GroupMetadata | null
};

const pink = chalk.magentaBright;
const white = chalk.white;

function fetchGroupMeta(sock: WASocket, jid: string): Promise<GroupMetadata | null> {
  const pending = inFlightMeta.get(jid);
  if (pending) return pending;

  const task = getCachedGroupMetadata(sock, jid)
    .then((meta) => {
      if (meta) {
        if (meta.subject) subjects.set(jid, meta.subject);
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
    const p = participants[i] as any;
    if (!p || (p.admin !== "admin" && p.admin !== "superadmin")) continue;

    if (p.id) {
      const id = decodeJid(p.id);
      admins.add(id);
      if (p.admin === "superadmin" && !superAdmin) superAdmin = decodeJid(cleanDeviceSuffix(p.id));
    }
    if (p.lid) admins.add(decodeJid(p.lid));

    const pn = p.phoneNumber || p.phone || p.pn;
    if (pn) {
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
  const botId = decodeJid(cleanDeviceSuffix(sock.user?.id || ""));
  const rawBotLid = (sock.user as any)?.lid;
  const botLid = rawBotLid ? decodeJid(cleanDeviceSuffix(rawBotLid)) : null;

  const target = decodeJid(cleanDeviceSuffix(sender));
  const cachedPn = target.endsWith("@lid") ? lidCache.get(target) : undefined;
  const targetPn = cachedPn && !cachedPn.endsWith("@lid") ? decodeJid(cleanDeviceSuffix(cachedPn)) : null;

  const isUserAdmin = admins.has(target) || (targetPn !== null && admins.has(targetPn));
  const isBotAdmin = admins.has(botId) || (botLid !== null && admins.has(botLid));
  const isSuperAdmin = superAdmin === target || (targetPn !== null && superAdmin === targetPn);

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
  const raw = unwrapMessage(msg.message);
  if (!raw) return;

  const chat = msg.key.remoteJid;
  if (!chat || !chat.endsWith("@g.us")) return;
  const messageId = msg.key.id;
  if (!messageId || !(await isPrimaryForIncomingMessage(client, chat, messageId))) return;

  const activitySender = msg.key.participant || chat;
  if (activitySender) db.recordGroupActivity(chat, activitySender);

  const isFromMe = Boolean(msg.key.fromMe);
  const rawSender = isFromMe ? cleanDeviceSuffix(client.user?.id || "") : msg.key.participant || chat;
  const altSender = (msg.key as any).participantAlt;
  if (rawSender && altSender) cacheLidPair(rawSender, altSender);

  const contentType = getCachedContentType(raw);
  const content = contentType ? (raw as any)[contentType] : undefined;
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

  const rest = text.slice(prefix.length).trim();
  const spaceIdx = rest.indexOf(" ");
  const cmdName = (spaceIdx === -1 ? rest : rest.slice(0, spaceIdx)).toLowerCase();
  if (!cmdName) return;

  const cmd = getCommand(cmdName);
  if (!cmd) return;

  const [resolved, admin] = await Promise.all([
    UserJid(client, chat, rawSender),
    cmd.admin || cmd.botadm ? resolveAdmin(client, chat, rawSender) : Promise.resolve(EMPTY_ADMIN)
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
    client.sendMessage(chat, { text: replyText }, { quoted: msg }).then(() => undefined, () => undefined);

  if (cmd.owner && !isOwner) {
    return reply("🎀 Este comando solo puede ser usado por la creadora del bot.");
  }
  if (cmd.admin && !admin.isUserAdmin && !isOwner) {
    return reply("🌸 Necesitas ser administrador del grupo para usar este comando.");
  }
  if (cmd.botadm && !admin.isBotAdmin) {
    return reply("🧸 Necesito ser administrador del grupo para ejecutar esto.");
  }

  const groupName = admin.metadata?.subject || subjects.get(chat) || db.getGroup(chat).name || "Grupo";
  const mainCmd = cmd.command[0] || cmdName;

  db.recordCommandUsage({
    userId: senderJid,
    number: sender,
    lid: resolved.lid,
    pushName,
    groupId: chat,
    groupName,
    commandName: mainCmd
  });

  const botNum = normalizeNumber(client.user?.id || "") || settings.dev;

  setImmediate(() => {
    logMessage({
      botName: settings.name,
      me: botNum,
      chatName: groupName,
      pushName,
      sender,
      isGroup: true,
      isCommand: true,
      isSelf: isFromMe,
      m: { type: contentType, body: text }
    });
  });

  const rawArgs = spaceIdx === -1 ? "" : rest.slice(spaceIdx + 1).trim();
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
    group: db.getGroup(chat, groupName),
    settings,
    reply,
    replyBanner: (caption: string, url: string): Promise<void> =>
      client.sendMessage(chat, { image: { url }, caption }, { quoted: msg }).then(() => undefined, () => undefined)
  };

  try {
    const run = (cmd as any).execute as ((m: Context) => Promise<void> | void) | undefined;
    if (run) {
      await (async function execute(melody: Context) {
        return await run(melody);
      })(melody);
    }
  } catch (err) {
    console.error(`${pink.bold("[×]")} ${white(`Fallo en ${cmdName}:`)}`, err);
  }
}
