import type { Command } from "#context";
import { db } from "#db";
import { UserJid } from "#helper";

type MatchState = { id: string; mode: string; time: string; format: string; players: string[]; subs: string[]; createdAt: number };
const modes: Record<string, { players: number; subs: number }> = {
  "4v4": { players: 4, subs: 4 },
  "6v6": { players: 6, subs: 4 },
  "8v8": { players: 8, subs: 4 },
  "12v12": { players: 12, subs: 4 },
  "16v16": { players: 16, subs: 4 }
};
function getMatch(group: string): MatchState | undefined { return db.getGroupFeature<MatchState>(group, "freefire_match"); }
function setMatch(group: string, match: MatchState): void { db.setGroupFeature(group, "freefire_match", match); }
function render(match: MatchState): string {
  const cap = modes[match.mode];
  const squads = Math.ceil(cap.players / 4);
  let out = `╭─── ୨୧ ───╮\n     🎮 𝗙𝗥𝗘𝗘 𝗙𝗜𝗥𝗘 · *${match.mode.toUpperCase()}*\n╰─── ୨୧ ───╯\n`;
  if (match.time) out += `> ⏱️ Horario: ${match.time}\n`;
  if (match.format) out += `> 🦢 Modalidad: *${match.format.toUpperCase()}*\n`;
  out += `╭─ 🥷 𝗝𝗨𝗚𝗔𝗗𝗢𝗥𝗘𝗦 · ${match.players.length}/${cap.players} ─╮\n`;
  for (let squad = 0; squad < squads; squad++) {
    const start = squad * 4; const end = Math.min(start + 4, cap.players);
    if (squads > 1) out += `\n𝗘𝗦𝗖𝗨𝗔𝗗𝗥𝗔 ${squad + 1}\n`;
    for (let i = start; i < end; i++) out += `> 🥷 ${match.players[i] ? `@${match.players[i].split("@")[0]}` : "—"}\n`;
  }
  out += `\n╭─ 🫧 𝗦𝗨𝗣𝗟𝗘𝗡𝗧𝗘𝗦 · ${match.subs.length}/${cap.subs} ─╮\n`;
  for (let i = 0; i < cap.subs; i++) out += `> 🫧 ${match.subs[i] ? `@${match.subs[i].split("@")[0]}` : "—"}\n`;
  out += `╰────────────────╯`;
  return out;
}
function board(match: MatchState, prefix: string) {
  return {
    replyButtons: {
      body: render(match),
      footer: "ᗜᗜ ׂ₎ 𝗔𝗿𝗹𝗲𝘁𝘁𝗲 · 𝗙𝗙",
      buttons: [
        { id: `${prefix}ffplayer`, text: "🥷 Jugador" },
        { id: `${prefix}ffsub`, text: "🫧 Suplente" },
        { id: `${prefix}ffleave`, text: "🚪 Salir" },
        { id: `${prefix}ffclear`, text: "🧹 Limpiar" }
      ]
    }
  };
}
async function resolveMentions(ctx: Parameters<Command["execute"]>[0], match: MatchState): Promise<string[]> {
  return Promise.all([...match.players, ...match.subs].map(async (id) => {
    const resolved = await UserJid(ctx.client, ctx.chat, id).catch(() => ({ pn: "", lid: "", number: "" }));
    return resolved.pn || resolved.lid || id;
  }));
}
const command: Command = {
  command: ["ffplayer","ffsub","ffleave","ffmatch","ffclear"],
  description: "Crea salas FF de 4v4 a 16v16 y administra anotaciones.",
  example: "4v4 8:30pm / clasificatoria",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Usa estos comandos dentro de un grupo.");
    const cmd = ctx.commandName.toLowerCase();
    let match = getMatch(ctx.chat);
    if (!match || !modes[match.mode] || Date.now() - match.createdAt > 72 * 60 * 60 * 1000) {
      if (match) db.setGroupFeature(ctx.chat, "freefire_match", {});
      return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No hay una sala FF activa ahorita.");
    }
    if (cmd === "ffmatch") {
      await ctx.client.sendMessage(ctx.chat, { ...board(match, ctx.prefix), mentions: await resolveMentions(ctx, match) }, { quoted: ctx.msg }); return;
    }
    if (cmd === "ffclear") {
      if (!ctx.isAdmin && !ctx.isOwner) return ctx.reply("ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Solo admins pueden limpiar la lista.");
      match.players = []; match.subs = [];
    } else {
    const already = match.players.includes(ctx.senderJid) || match.subs.includes(ctx.senderJid);
    if (cmd === "ffleave") {
      if (!already) return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No estás anotado en la sala.");
      match.players = match.players.filter((id) => id !== ctx.senderJid); match.subs = match.subs.filter((id) => id !== ctx.senderJid);
    } else if (already) return ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Ya estás anotado en esta sala.");
    else if (cmd === "ffsub") {
      if (match.subs.length >= modes[match.mode].subs) return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Ya se llenaron los lugares de suplente.");
      match.subs.push(ctx.senderJid);
    } else {
      if (match.players.length >= modes[match.mode].players) return ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ La escuadra está llena; intenta con *${ctx.prefix}ffsub*.`);
      match.players.push(ctx.senderJid);
    }
    }
    setMatch(ctx.chat, match);
    const mentions = [...match.players, ...match.subs];
    const mentionTargets = await Promise.all(mentions.map(async (id) => {
      const resolved = await UserJid(ctx.client, ctx.chat, id).catch(() => ({ pn: "", lid: "" }));
      return resolved.pn || resolved.lid || id;
    }));
    await ctx.client.sendMessage(ctx.chat, { ...board(match, ctx.prefix), mentions: mentionTargets }, { quoted: ctx.msg });
  }
};
export default command;
