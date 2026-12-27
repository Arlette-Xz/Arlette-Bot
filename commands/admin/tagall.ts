import { normalizeNumber } from "#helper";
import type { Command, Context } from "#context";

export default {
  command: ["tagall", "todos", "invocar", "mentionall"],
  description: "Menciona a todos los miembros del grupo (solo administradores).",
  example: "tagall Reunión ahora",
  admin: true,
  async execute(ctx: Context) {
    const { client: sock, chat, msg, groupMetadata, text: customMsg } = ctx;

    const participants = groupMetadata?.participants || [];
    const mentions = participants.map((p) => p.id).filter(Boolean);

    const header =
      `   ⌗ 📢 ׂ̼⃨ ⋮ *INVOCANDO AL GRUPO*\n` +
      `   ⌗ 🌸 ׂ̼⃨ ⋮ *${groupMetadata?.subject || "Grupo"}*\n` +
      (customMsg ? `\n> 💬 ${customMsg}\n` : "\n");

    const list = participants
      .map((p) => {
        const num = normalizeNumber(String(p.id || ""));
        return `⃞̨࣪▒ 🎀̨ᩧ @${num || String(p.id).split("@")[0]}`;
      })
      .join("\n");

    await sock.sendMessage(chat, { text: `${header}\n${list}`, mentions }, { quoted: msg });
  }
} satisfies Command;
