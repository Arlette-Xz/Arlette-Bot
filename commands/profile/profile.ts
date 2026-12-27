import { db } from "#db";

export default {
  command: ["profile", "perfil", "me"],
  description: "Muestra tu perfil o el de un usuario mencionado o citado.",
  example: "profile @usuario",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, settings } = ctx;
    const s = settings as any;
    const coinName = s?.coin || "Sweets";

    const ctxInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const mentioned = ctxInfo?.mentionedJid?.[0];
    const quoted = ctxInfo?.participant;
    const sender = ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";

    const targetJid = mentioned || quoted || sender;
    if (!targetJid) {
      return ctx.reply("🎀 No se pudo identificar al usuario.");
    }

    const user = db.getUser(targetJid, {
      number: targetJid.split("@")[0],
      pushName: targetJid === sender ? msg?.pushName || "Usuario" : undefined
    });

    const expInLevel = user.exp % 100;
    const expNeeded = 100;
    const registeredDate = new Date(user.registeredAt).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
    const statusText = user.banned ? "Baneado" : "Activo";
    const mentionTag = `@${targetJid.split("@")[0]}`;

    const caption =
      `   ⌗ 🪞 ׂ̼⃨ ⋮ *PERFIL*\n\n` +
      `⃞̨࣪▒ 🎀̨ᩧ 𝗨𝘀𝗎𝖺𝗋𝗂𝗈 : ${mentionTag}\n` +
      `⃞̨࣪▒ 🌸̨ᩧ 𝗡𝗈𝗺𝗯𝗿𝖾 : *${user.pushName}*\n` +
      `⃞̨࣪▒ 🍰̨ᩧ *${coinName}* : *${user.diamonds.toLocaleString("en-US")}*\n` +
      `⃞̨࣪▒ 🦢̨ᩧ 𝗡𝗂𝗏𝖾𝗅 : *${user.level}*\n` +
      `⃞̨࣪▒ ✨̨ᩧ 𝗘𝘅𝗉 : *${user.exp}* (${expInLevel}/${expNeeded})\n` +
      `⃞̨࣪▒ 🩰̨ᩧ 𝗖𝗈𝗺𝗮𝗇𝖽𝗈𝘀 : *${user.commandsUsed.toLocaleString("en-US")}*\n` +
      `⃞̨࣪▒ 🫧̨ᩧ 𝗘𝘀𝗍𝖺𝖽𝗈 : *${statusText}*\n` +
      `⃞̨࣪▒ 📅̨ᩧ 𝗥𝖾𝗀𝗂𝗌𝗍𝗋𝗈 : *${registeredDate}*`;

    let pfpUrl = "";
    try {
      pfpUrl = await sock.profilePictureUrl(targetJid, "image");
    } catch {}

    if (pfpUrl) {
      await sock
        .sendMessage(
          chat,
          {
            image: { url: pfpUrl },
            caption,
            mentions: [targetJid]
          },
          { quoted: msg }
        )
        .catch(() =>
          sock
            .sendMessage(chat, { text: caption, mentions: [targetJid] }, { quoted: msg })
            .catch(() => null)
        );
      return;
    }

    await sock
      .sendMessage(chat, { text: caption, mentions: [targetJid] }, { quoted: msg })
      .catch(() => null);
  }
};
