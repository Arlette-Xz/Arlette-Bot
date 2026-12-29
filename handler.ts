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
const LINK_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|chat\.whatsapp\.com\/[^\s]+|wa\.me\/[^\s]+|t\.me\/[^\s]+|discord\.(gg|com\/invite)\/[^\s]+|\b[a-z0-9-]+\.(com|net|org|io|me|gg|xyz|co|info|ly|link|app|shop|site|tv|cc)\b(\/[^\s]*)?)/i;
const EMPTY_ADMIN = Object.freeze({
  isUserAdmin: false,
  isBotAdmin: false,
  isSuperAdmin: false,
  superAdminJid: null as string | null,
  metadata: null as GroupMetadata | null
});

const pink = chalk.magentaBright;
const white = chalk.white;

function formatAfkTime(ms: number): string {
  const totalSeconds = Math.max(1, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 && days === 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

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

  const chat = msg.key.remoteJid;
  if (!chat || !chat.endsWith("@g.us")) return;

  const isFromMe = Boolean(msg.key.fromMe);
  const rawSender = isFromMe ? cleanDeviceSuffix(client.user?.id || "") : msg.key.participant || "";
  if (!rawSender) return;

  const altSender = (msg.key as { participantAlt?: string }).participantAlt;
  if (altSender) cacheLidPair(rawSender, altSender);

  const mutedSet = db.muted.get(chat);
  const senderClean = cleanDeviceSuffix(rawSender);
  const senderNum = rawSender.split(":")[0];
  if (
    !isFromMe &&
    mutedSet &&
    (mutedSet.has(rawSender) || mutedSet.has(senderClean) || mutedSet.has(senderNum) || (altSender && mutedSet.has(cleanDeviceSuffix(altSender))))
  ) {
    await client.sendMessage(chat, { delete: msg.key }).catch(() => null);
    return;
  }

  const raw = unwrapMessage(msg.message);
  if (!raw) return;

  const contentType = getCachedContentType(raw);
  const content = contentType ? (raw as Record<string, any>)[contentType] : undefined;
  let text = extractMessageBody(raw, content).trim();
  const nativeFlowResponse = (raw as Record<string, any>).interactiveResponseMessage?.nativeFlowResponseMessage;
  const buttonResponseId =
    (raw as Record<string, any>).buttonsResponseMessage?.selectedButtonId ||
    (raw as Record<string, any>).templateButtonReplyMessage?.selectedId ||
    (raw as Record<string, any>).listResponseMessage?.singleSelectReply?.selectedRowId;
  if (buttonResponseId) text = String(buttonResponseId).trim();
  else if (nativeFlowResponse?.paramsJson) {
    try {
      const params = JSON.parse(nativeFlowResponse.paramsJson);
      if (typeof params?.id === "string" && params.id.trim()) text = params.id.trim();
    } catch {}
  }

  if (!isFromMe && db.afk.size > 0) {
    const senderAfk = db.afk.get(senderClean) || db.afk.get(rawSender);
    const lowerText = text.toLowerCase();
    const isCallingAfk = prefixes.some((p) => lowerText.startsWith(`${p}afk`));

    if (senderAfk && !isCallingAfk) {
      db.clearAfk([
        senderClean,
        rawSender,
        senderAfk.jid ? cleanDeviceSuffix(senderAfk.jid) : ""
      ]);
      const elapsed = formatAfkTime(Date.now() - senderAfk.since);
      const returnJid = senderAfk.jid || rawSender;
      const returnTag = senderAfk.tag || `@${returnJid.split("@")[0]}`;
      await client
        .sendMessage(
          chat,
          {
            text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ ${returnTag} \`𝗩olvió\` del AFK.\n> 🦢 Estuvo: *${elapsed}*\n> 📝 Motivo: ${senderAfk.reason}`,
            mentions: returnJid ? [returnJid] : []
          },
          { quoted: msg }
        )
        .catch(() => null);
    }

    const ctxInfo = content?.contextInfo;
    const mentioned = new Set<string>();
    if (Array.isArray(ctxInfo?.mentionedJid)) {
      for (const j of ctxInfo.mentionedJid) {
        if (typeof j === "string") mentioned.add(j);
      }
    }
    if (typeof ctxInfo?.participant === "string") {
      mentioned.add(ctxInfo.participant);
    }

    for (const target of mentioned) {
      const targetClean = cleanDeviceSuffix(target);
      if (targetClean === senderClean) continue;
      const info = db.afk.get(targetClean) || db.afk.get(target);
      if (info) {
        const elapsed = formatAfkTime(Date.now() - info.since);
        const targetJid = info.jid || target;
        const targetTag = info.tag || `@${targetJid.split("@")[0]}`;
        await client
          .sendMessage(
            chat,
            {
              text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ ${targetTag} está \`𝗔𝗙𝗞\` (${elapsed}).\n> 🦢 Motivo: ${info.reason}`,
              mentions: targetJid ? [targetJid] : []
            },
            { quoted: msg }
          )
          .catch(() => null);
      }
    }
  }

  if (!text) return;

  const groupData = db.getGroup(chat, subjects.get(chat));

  if (groupData.antilink && !isFromMe && LINK_REGEX.test(text)) {
    const [resolved, admin] = await Promise.all([
      UserJid(client, chat, rawSender),
      resolveAdmin(client, chat, rawSender)
    ]);
    const isOwner = isSenderOwner(rawSender, resolved.pn, isFromMe);

    if (!isOwner && !admin.isUserAdmin) {
      if (admin.isBotAdmin) {
        await client.sendMessage(chat, { delete: msg.key }).catch(() => null);
        await client.groupParticipantsUpdate(chat, [rawSender], "remove").catch(() => null);
        await client
          .sendMessage(chat, {
            text: `ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ @${rawSender.split("@")[0]} fue \`𝗘xpulsado\` por enviar enlaces.`,
            mentions: [rawSender]
          })
          .catch(() => null);
      }
      return;
    }
  }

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

  const isOnlyAdmin = Boolean(groupData.onlyadmin);

  const needsAdmin = Boolean(cmd.admin || cmd.botadm || isOnlyAdmin);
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
  
  if (isOnlyAdmin && !admin.isUserAdmin && !isOwner) return;

  if (cmd.owner && !isOwner) {
    return reply("ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Este comando solo puede ser usado por la `𝗖readora` del bot.");
  }
  if (cmd.admin && !admin.isUserAdmin && !isOwner) {
    return reply("ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Necesitas ser `𝗔dministrador` del grupo para usar este comando.");
  }
  if (cmd.botadm && !admin.isBotAdmin) {
    return reply("ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Necesito ser `𝗔dministrador` del grupo para ejecutar esto.");
  }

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
