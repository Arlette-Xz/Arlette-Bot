import {
  jidNormalizedUser,
  getContentType,
  type WASocket,
  type GroupMetadata,
  type proto
} from "baileys";

const groupCache = new Map<string, { metadata: GroupMetadata; timestamp: number }>();
const groupMetadataRequests = new Map<string, Promise<GroupMetadata>>();
const groupMetadataGeneration = new Map<string, number>();
export const lidCache = new Map<string, string>();
const METADATA_TTL_MS = 5 * 60_000;

setInterval(() => {
  const now = Date.now();
  for (const [key, item] of groupCache) {
    if (now - item.timestamp > METADATA_TTL_MS) groupCache.delete(key);
  }
  if (lidCache.size > 2500) {
    const keys = lidCache.keys();
    for (let i = 0; i < 500; i++) {
      const k = keys.next().value;
      if (!k) break;
      lidCache.delete(k);
    }
  }
}, 15_000).unref();

const contentTypeCache = new WeakMap<object, string | undefined>();
const NON_DIGIT_REGEX = /\D+/g;

export function isPnUser(jid: string): boolean {
  return typeof jid === "string" && jid.endsWith("@s.whatsapp.net");
}

export function isLidUser(jid: string): boolean {
  return typeof jid === "string" && jid.endsWith("@lid");
}

export function cleanDeviceSuffix(jid = ""): string {
  if (!jid || typeof jid !== "string") return "";
  const colonIdx = jid.indexOf(":");
  if (colonIdx === -1) return jid;
  const atIdx = jid.indexOf("@", colonIdx);
  if (atIdx === -1) return jid.slice(0, colonIdx);
  return jid.slice(0, colonIdx) + jid.slice(atIdx);
}

export function normalizeJidNative(jid = ""): string {
  if (!jid || typeof jid !== "string") return "";
  if (typeof jidNormalizedUser === "function") {
    return jidNormalizedUser(jid);
  }
  return cleanDeviceSuffix(jid).replace("@c.us", "@s.whatsapp.net");
}

export function normalizeNumber(x: unknown): string {
  if (!x) return "";
  const str = String(x);
  const atIndex = str.indexOf("@");
  const base = atIndex !== -1 ? str.slice(0, atIndex) : str;
  const colonIndex = base.indexOf(":");
  const target = colonIndex !== -1 ? base.slice(0, colonIndex) : base;
  const digits = target.replace(NON_DIGIT_REGEX, "");

  if (digits.startsWith("52") && !digits.startsWith("521") && digits.length === 12) {
    return `521${digits.slice(2)}`;
  }
  return digits;
}

export function decodeJid(jid: string): string {
  return normalizeJidNative(jid);
}

export function syncGroupMetadataToHelper(jid: string, metadata: GroupMetadata): void {
  const cleanGroup = cleanDeviceSuffix(jid);
  groupCache.set(cleanGroup, { metadata, timestamp: Date.now() });

  const parts = metadata.participants;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i] as any;
    const pId = cleanDeviceSuffix(p.id || "");
    const pLid = cleanDeviceSuffix(p.lid || "");
    const pPhone = p.phoneNumber ? `${normalizeNumber(p.phoneNumber)}@s.whatsapp.net` : "";

    if (pLid && isPnUser(pId)) {
      lidCache.set(pLid, pId);
      lidCache.set(pId, pLid);
    } else if (pLid && isPnUser(pPhone)) {
      lidCache.set(pLid, pPhone);
      lidCache.set(pPhone, pLid);
    }
  }
}

export function invalidateGroupMetadataCache(jid: string): void {
  const cleanGroupJid = cleanDeviceSuffix(jid);
  if (!cleanGroupJid) return;
  groupMetadataGeneration.set(cleanGroupJid, (groupMetadataGeneration.get(cleanGroupJid) || 0) + 1);
  groupCache.delete(cleanGroupJid);
  groupMetadataRequests.delete(cleanGroupJid);
}

export async function getGroupMetadataOnce(sock: WASocket, jid: string): Promise<GroupMetadata> {
  const cleanGroupJid = cleanDeviceSuffix(jid);
  const cached = groupCache.get(cleanGroupJid);
  if (cached && Date.now() - cached.timestamp < METADATA_TTL_MS) return cached.metadata;

  const pending = groupMetadataRequests.get(cleanGroupJid);
  if (pending) return pending;

  const generation = groupMetadataGeneration.get(cleanGroupJid) || 0;
  const request = sock
    .groupMetadata(cleanGroupJid)
    .then((metadata) => {
      if ((groupMetadataGeneration.get(cleanGroupJid) || 0) === generation) {
        syncGroupMetadataToHelper(cleanGroupJid, metadata);
      }
      return metadata;
    })
    .finally(() => {
      if (groupMetadataRequests.get(cleanGroupJid) === request) {
        groupMetadataRequests.delete(cleanGroupJid);
      }
    });

  groupMetadataRequests.set(cleanGroupJid, request);
  return request;
}

export async function resolveTargetUser(sock: WASocket, input: string): Promise<string | null> {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();

  if (trimmed.startsWith("@") && !trimmed.includes("@s.whatsapp.net") && !trimmed.includes("@lid")) {
    const digits = normalizeNumber(trimmed);
    if (digits.length >= 7) {
      const pn = `${digits}@s.whatsapp.net`;
      if (sock?.onWhatsApp) {
        const res = await sock.onWhatsApp(pn).catch(() => null);
        if (res?.[0]?.jid) return cleanDeviceSuffix(res[0].jid);
      }
      return pn;
    }
  }

  const clean = normalizeJidNative(trimmed);
  if (isPnUser(clean)) return clean;

  if (isLidUser(clean)) {
    const cached = lidCache.get(clean);
    if (cached && isPnUser(cached)) return cached;
  }

  const num = normalizeNumber(clean);
  return num ? `${num}@s.whatsapp.net` : clean;
}

export function getCachedContentType(rawMsg: proto.IMessage | null | undefined): string | undefined {
  if (!rawMsg || typeof rawMsg !== "object") return undefined;
  const cached = contentTypeCache.get(rawMsg);
  if (cached !== undefined) return cached;

  const type =
    typeof getContentType === "function"
      ? getContentType(rawMsg)
      : Object.keys(rawMsg).find((k) => k !== "messageContextInfo" && k !== "senderKeyDistributionMessage");

  contentTypeCache.set(rawMsg, type);
  return type;
}

export function unwrapMessage(message: proto.IMessage | null | undefined): proto.IMessage | null | undefined {
  if (!message || typeof message !== "object") return message;
  let raw: any = message;

  if (raw.ephemeralMessage?.message) raw = raw.ephemeralMessage.message;
  if (raw.viewOnceMessage?.message) raw = raw.viewOnceMessage.message;
  if (raw.viewOnceMessageV2?.message) raw = raw.viewOnceMessageV2.message;
  if (raw.viewOnceMessageV2Extension?.message) raw = raw.viewOnceMessageV2Extension.message;
  if (raw.documentWithCaptionMessage?.message) raw = raw.documentWithCaptionMessage.message;

  return raw;
}

export function extractMessageBody(rawMsg: any, msgContent?: any): string {
  if (!rawMsg) return "";
  if (rawMsg.conversation) return rawMsg.conversation;
  if (msgContent?.text) return msgContent.text;
  if (msgContent?.caption) return msgContent.caption;
  if (msgContent?.selectedButtonId) return msgContent.selectedButtonId;
  if (msgContent?.singleSelectReply?.selectedRowId) return msgContent.singleSelectReply.selectedRowId;
  if (msgContent?.selectedId) return msgContent.selectedId;
  return "";
}

export async function UserJid(
  conn: WASocket,
  chatJid: string,
  candidateJid?: string
): Promise<{ pn: string; lid: string; number: string }> {
  const target = normalizeJidNative(candidateJid || chatJid);
  if (!target) return { pn: "", lid: "", number: "" };

  if (isPnUser(target)) {
    const knownLid = lidCache.get(target);
    return {
      pn: target,
      lid: knownLid && isLidUser(knownLid) ? knownLid : "",
      number: normalizeNumber(target)
    };
  }

  const cached = lidCache.get(target);
  if (cached && isPnUser(cached)) {
    return {
      pn: cached,
      lid: isLidUser(target) ? target : "",
      number: normalizeNumber(cached)
    };
  }

  if (chatJid && chatJid.endsWith("@g.us")) {
    const cleanGroupJid = cleanDeviceSuffix(chatJid);
    let meta = groupCache.get(cleanGroupJid)?.metadata;

    if (!meta && conn?.groupMetadata) {
      meta = await getGroupMetadataOnce(conn, cleanGroupJid).catch(() => null) as GroupMetadata;
    }

    if (meta?.participants) {
      const parts = meta.participants;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i] as any;
        const pId = cleanDeviceSuffix(p.id || "");
        const pLid = cleanDeviceSuffix(p.lid || "");

        if (pId === target || pLid === target) {
          const rawPhone = p.phoneNumber || (isPnUser(pId) ? pId : null);
          if (rawPhone) {
            const finalPn = isPnUser(rawPhone) ? rawPhone : `${normalizeNumber(rawPhone)}@s.whatsapp.net`;
            const finalLid = isLidUser(target) ? target : pLid;
            if (finalLid) {
              lidCache.set(finalLid, finalPn);
              lidCache.set(finalPn, finalLid);
            }
            return {
              pn: finalPn,
              lid: finalLid,
              number: normalizeNumber(finalPn)
            };
          }
        }
      }
    }
  }

  const num = normalizeNumber(target);
  return {
    pn: `${num}@s.whatsapp.net`,
    lid: isLidUser(target) ? target : "",
    number: num
  };
}
