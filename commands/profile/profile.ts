import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { db } from "#db";

const DEFAULT_PFP = "https://cdn.sventy.store/files/3804il4b.jpeg";

async function resolveProfilePicture(sock: any, jids: string[]): Promise<string> {
  const uniqueJids = Array.from(new Set(jids.filter(Boolean)));
  for (const jid of uniqueJids) {
    try {
      const fetched = await Promise.race([
        sock.profilePictureUrl(jid, "image"),
        new Promise<string>((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500))
      ]);
      if (fetched) return fetched;
    } catch {}
  }
  return DEFAULT_PFP;
}

export default {
  command: ["profile", "perfil", "me"],
  description: "Muestra tu perfil o el de un usuario mencionado o citado.",
  example: "profile @usuario",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, settings } = ctx;
    const s = settings as any;
    const coinName = s?.coin || "Sweets";

    const raw = unwrapMessage(msg?.message);
    const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
    const mentionedJid = contextInfo?.mentionedJid?.[0];
    const quotedSender = contextInfo?.participant;
    const argument = ctx.args?.[0];

    let targetCandidate = mentionedJid || quotedSender || null;
    if (!targetCandidate && argument && !argument.startsWith("@")) {
      const number = normalizeNumber(argument);
      if (number) targetCandidate = `${number}@s.whatsapp.net`;
    }

    if (!targetCandidate) {
      targetCandidate = ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    }

    const resolved = await UserJid(sock, chat, targetCandidate);
    const candidateIsLid = isLidUser(targetCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(targetCandidate));

    const targetJid = resolved.lid || (candidateIsLid ? targetCandidate : resolved.pn || targetCandidate);
    const isSender =
      (resolvedPnIsKnown && normalizeNumber(resolved.pn) === normalizeNumber(ctx.senderJid)) ||
      (Boolean(resolved.lid) && resolved.lid === ctx.user?.lid) ||
      targetCandidate === ctx.senderJid ||
      targetCandidate === ctx.user?.lid;

    const userIds = Array.from(new Set([resolved.pn, resolved.lid, targetCandidate].filter(Boolean) as string[]));

    let storedUser: any = null;
    let storedName = "";
    for (const userId of userIds) {
      if (!db.hasUser(userId)) continue;
      const u = db.getUser(userId);
      if (!storedUser) storedUser = u;
      const cleanName = String(u.pushName || "").trim().replace(/^@+/, "");
      if (cleanName && cleanName !== "Usuario") {
        storedName = cleanName;
        break;
      }
    }

    const primaryDbId = isSender
      ? ctx.senderJid || targetJid
      : resolvedPnIsKnown
        ? resolved.pn
        : targetJid;

    const user =
      storedUser ||
      db.getUser(primaryDbId, {
        number: resolvedPnIsKnown ? normalizeNumber(resolved.pn) : normalizeNumber(targetCandidate),
        lid: resolved.lid || (candidateIsLid ? targetCandidate : ""),
        pushName: isSender ? ctx.user?.pushName || msg?.pushName || "Usuario" : undefined
      });

    const pfpCandidates = isSender
      ? [ctx.senderJid, resolved.pn, resolved.lid, targetCandidate]
      : [resolved.pn, resolved.lid, targetCandidate];

    const [pfpUrl, fetchedUsername] = await Promise.all([
      resolveProfilePicture(sock, pfpCandidates),
      !storedName && !isSender && typeof sock.fetchUsernames === "function"
        ? Promise.race([
            sock
              .fetchUsernames(resolved.lid || targetJid)
              .then((list: any[]) => list?.find((entry) => entry?.username)?.username || "")
              .catch(() => ""),
            new Promise<string>((resolve) => setTimeout(() => resolve(""), 1500))
          ])
        : Promise.resolve("")
    ]);

    const phoneNumber = resolvedPnIsKnown
      ? normalizeNumber(resolved.pn)
      : candidateIsLid
        ? ""
        : normalizeNumber(targetCandidate);

    const displayName =
      storedName ||
      (isSender ? (ctx.user?.pushName || msg?.pushName || "").trim() : "") ||
      (fetchedUsername ? fetchedUsername.replace(/^@+/, "") : "") ||
      phoneNumber ||
      "Usuario";

    const coinBalance = db.getCoin(chat, user.id);
    const expInLevel = user.exp % 100;
    const registeredDate = new Date(user.registeredAt).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
    const statusText = user.banned ? "Baneado" : "Activo";

    const genderLower = String(user.gender || "").trim().toLowerCase();
    const marriedLabel =
      genderLower === "hombre"
        ? "Casado con"
        : genderLower === "mujer"
          ? "Casada con"
          : "Casad@ con";

    let lines = [
      `   ⌗ 🪞 ׂ̼⃨ ⋮ *PERFIL*`,
      ``,
      `⃞̨࣪▒ 🌸̨ᩧ 𝗡𝗈𝗺𝗯𝗿𝖾 : *${displayName}*`
    ];

    if (user.gender) {
      lines.push(`⃞̨࣪▒ 🎀̨ᩧ 𝗚𝖾́𝗇𝖾𝗋𝗈 : *${user.gender}*`);
    }

    if (user.birthday) {
      lines.push(`⃞̨࣪▒ 🎂̨ᩧ 𝗖𝗎𝗺𝗽𝗹𝖾 : *${user.birthday}*`);
    }

    if (user.description) {
      lines.push(`⃞̨࣪▒ 📝̨ᩧ 𝗗𝖾𝗌𝗰 : *${user.description}*`);
    }

    if (user.marriedTo) {
      const partner = db.getUser(user.marriedTo);
      const partnerName =
        partner.pushName && partner.pushName !== "Usuario"
          ? partner.pushName
          : partner.number || user.marriedTo.split("@")[0];
      lines.push(`⃞̨࣪▒ 💍̨ᩧ *${marriedLabel}* : *${partnerName}*`);
    }

    lines.push(
      `⃞̨࣪▒ 🍰̨ᩧ *${coinName}* : *${coinBalance.toLocaleString("en-US")}*`,
      `⃞̨࣪▒ 🦢̨ᩧ 𝗡𝗂𝗏𝖾𝗅 : *${user.level}*`,
      `⃞̨࣪▒ ✨̨ᩧ 𝗘𝘅𝗉 : *${user.exp}* (${expInLevel}/100)`,
      `⃞̨࣪▒ 🩰̨ᩧ 𝗖𝗈𝗺𝗮𝗇𝖽𝗈𝘀 : *${user.commandsUsed.toLocaleString("en-US")}*`,
      `⃞̨࣪▒ 🫧̨ᩧ 𝗘𝘀𝗍𝖺𝖽𝗈 : *${statusText}*`,
      `⃞̨࣪▒ 📅̨ᩧ 𝗥𝖾𝗀𝗂𝗌𝗍𝗋𝗈 : *${registeredDate}*`
    );

    const caption = lines.join("\n");

    await sock
      .sendMessage(chat, { image: { url: pfpUrl }, caption }, { quoted: msg })
      .catch(() =>
        sock.sendMessage(chat, { image: { url: DEFAULT_PFP }, caption }, { quoted: msg }).catch(() => null)
      );
  }
};
