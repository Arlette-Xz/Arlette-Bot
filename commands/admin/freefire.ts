import { randomUUID } from "node:crypto";
import type { Command } from "#context";
import { db } from "#db";
import { UserJid } from "#helper";

type MatchState = { id: string; mode: string; time: string; format: string; players: string[]; subs: string[]; createdAt: number };
const modes: Record<string, { players: number; subs: number }> = {
  "4v4": { players: 4, subs: 2 }, "6v6": { players: 6, subs: 2 }, "8v8": { players: 8, subs: 3 }, "12v12": { players: 12, subs: 4 }, "16v16": { players: 16, subs: 4 }
};
const aliases: Record<string, string> = { "4vs4":"4v4", "4x4":"4v4", vs4:"4v4", "6vs6":"6v6", "6x6":"6v6", vs6:"6v6", "8vs8":"8v8", "8x8":"8v8", vs8:"8v8", "12vs12":"12v12", "12x12":"12v12", vs12:"12v12", "16vs16":"16v16", "16x16":"16v16", vs16:"16v16" };
function getMatch(group: string): MatchState | undefined { return db.getGroupFeature<MatchState>(group, "freefire_match"); }
function parseTime(input: string): string {
  const m = input.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return "";
  let h = Number(m[1]); const min = Number(m[2] || 0); const suffix = m[3]?.toLowerCase();
  if (min > 59 || h > 23 || (suffix && (h < 1 || h > 12))) return "";
  if (suffix === "pm" && h < 12) h += 12;
  if (suffix === "am" && h === 12) h = 0;
  const fmt = (offset: number) => { const t = (h * 60 + min + offset * 60) % 1440; const hh = Math.floor(t / 60); return `${hh % 12 || 12}:${String(t % 60).padStart(2,"0")} ${hh >= 12 ? "PM" : "AM"}`; };
  return `🇲🇽 ${fmt(0)} · 🇨🇴 ${fmt(1)} · 🇦🇷 ${fmt(3)}`;
}
function render(m: MatchState, prefix: string): string {
  const cap = modes[m.mode]; const squads = Math.ceil(cap.players / 4);
  let out = `ᗜᗜ ׂ₎🎮ິㅤ࣭ㅤׄㅤ 𝗦𝗮𝗹𝗮 𝗙𝗿𝗲𝗲 𝗙𝗶𝗿𝗲 · *${m.mode.toUpperCase()}*\n`;
  if (m.time) out += `> ⏱️ Horario: ${m.time}\n`;
  if (m.format) out += `> 🦢 Modalidad: *${m.format.toUpperCase()}*\n`;
  out += `> 🩰 Cupos: *${m.players.length}/${cap.players}* · Suplentes: *${m.subs.length}/${cap.subs}*\n\n`;
  for (let s = 0; s < squads; s++) { out += `𝗘𝗦𝗖𝗨𝗔𝗗𝗥𝗔 ${s+1}\n`; for (let i=s*4; i<Math.min((s+1)*4,cap.players); i++) out += `> 🥷 ${m.players[i] ? `@${m.players[i].split("@")[0]}` : "—"}\n`; out += "\n"; }
  out += "𝗦𝗨𝗣𝗟𝗘𝗡𝗧𝗘𝗦\n"; for (let i=0;i<cap.subs;i++) out += `> 🫧 ${m.subs[i] ? `@${m.subs[i].split("@")[0]}` : "—"}\n`;
  return `${out}\n> Anotarte: *${prefix}ffplayer* · suplente: *${prefix}ffsub* · salir: *${prefix}ffleave*`;
}
const command: Command = {
  command: ["4v4","4vs4","4x4","vs4","6v6","6vs6","6x6","vs6","8v8","8vs8","8x8","vs8","12v12","12vs12","12x12","vs12","16v16","16vs16","16x16","vs16","ffplayer","ffsub","ffleave","ffclear","ffmatch"],
  description: "Crea salas FF de 4v4 a 16v16 y administra las anotaciones.",
  example: "4v4 8:30pm / clasificatoria",
  async execute(ctx) {
    if (!ctx.chat.endsWith("@g.us")) return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Usa estos comandos en un grupo.");
    const cmd = ctx.commandName.toLowerCase(); const mode = modes[cmd] ? cmd : aliases[cmd];
    if (mode) {
      if (!ctx.isAdmin && !ctx.isOwner) return ctx.reply("ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Solo un admin puede crear o reemplazar la sala.");
      const old = getMatch(ctx.chat); const raw = ctx.text.trim(); let time = ""; let format = raw;
      if (raw.includes("/")) { const [a,...rest]=raw.split("/"); time=parseTime(a.trim()); format=rest.join("/").trim(); }
      else { const first=raw.split(/\s+/)[0]||""; const parsed=parseTime(first); if(parsed){time=parsed;format=raw.slice(first.length).trim();} }
      const match: MatchState={id:randomUUID(),mode,time,format,players:[],subs:[],createdAt:Date.now()};
      db.setGroupFeature(ctx.chat,"freefire_match",match);
      return ctx.client.sendMessage(ctx.chat,{text:render(match,ctx.prefix)},{quoted:ctx.msg});
    }
    let match=getMatch(ctx.chat);
    if(!match||!modes[match.mode]||Date.now()-match.createdAt>72*60*60*1000){db.setGroupFeature(ctx.chat,"freefire_match",{});return ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No hay sala activa. Un admin puede crear una con *${ctx.prefix}4v4* a *${ctx.prefix}16v16*.`);}
    if(cmd==="ffclear") { if(!ctx.isAdmin&&!ctx.isOwner)return ctx.reply("ᗜᗜ ׂ₎🌟ິㅤ࣭ㅤׄㅤ Solo admins pueden limpiar la lista.");match.players=[];match.subs=[]; }
    else {
      const registered=match.players.includes(ctx.senderJid)||match.subs.includes(ctx.senderJid);
      if(cmd==="ffleave"){if(!registered)return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No estás anotado.");match.players=match.players.filter(x=>x!==ctx.senderJid);match.subs=match.subs.filter(x=>x!==ctx.senderJid);}
      else if(registered)return ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Ya estás anotado.");
      else if(cmd==="ffsub"){if(match.subs.length>=modes[match.mode].subs)return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Ya se llenaron los suplentes.");match.subs.push(ctx.senderJid);}
      else {if(match.players.length>=modes[match.mode].players)return ctx.reply(`ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Cupos llenos; prueba *${ctx.prefix}ffsub*.`);match.players.push(ctx.senderJid);}
    }
    db.setGroupFeature(ctx.chat,"freefire_match",match);
    const registered = [...match.players, ...match.subs];
    const mentions = await Promise.all(registered.map(async (id) => {
      const resolved = await UserJid(ctx.client, ctx.chat, id).catch(() => ({ pn: "", lid: "" }));
      return resolved.pn || resolved.lid || id;
    }));
    return ctx.client.sendMessage(ctx.chat,{text:render(match,ctx.prefix),mentions},{quoted:ctx.msg});
  }
}; export default command;
