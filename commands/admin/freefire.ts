import { randomUUID } from "node:crypto";
import type { Command } from "#context";
import { db } from "#db";

type Mode = { players: number; subs: number };
const modes: Record<string, Mode> = { "4v4": { players: 4, subs: 4 }, "6v6": { players: 6, subs: 4 }, "8v8": { players: 8, subs: 4 }, "12v12": { players: 12, subs: 4 }, "16v16": { players: 16, subs: 4 } };
const aliases: Record<string, string> = { "4vs4":"4v4", "4x4":"4v4", vs4:"4v4", "6vs6":"6v6", "6x6":"6v6", vs6:"6v6", "8vs8":"8v8", "8x8":"8v8", vs8:"8v8", "12vs12":"12v12", "12x12":"12v12", vs12:"12v12", "16vs16":"16v16", "16x16":"16v16", vs16:"16v16" };
function parseTime(input: string): string {
  const m=input.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i); if(!m)return "";
  let h=Number(m[1]); const min=Number(m[2]||0); const suffix=m[3]?.toLowerCase();
  if(min>59||h>23||(suffix&&(h<1||h>12)))return "";if(suffix==="pm"&&h<12)h+=12;if(suffix==="am"&&h===12)h=0;
  const fmt=(off:number)=>{const n=(h*60+min+off*60)%1440,hr=Math.floor(n/60);return `${hr%12||12}:${String(n%60).padStart(2,"0")} ${hr>=12?"PM":"AM"}`;};return `🇲🇽 ${fmt(0)} · 🇨🇴 ${fmt(1)} · 🇦🇷 ${fmt(3)}`;
}
const command:Command={command:["4v4","4vs4","4x4","vs4","6v6","6vs6","6x6","vs6","8v8","8vs8","8x8","vs8","12v12","12vs12","12x12","vs12","16v16","16vs16","16x16","vs16"],description:"Crea una sala de Free Fire en el grupo.",example:"4v4 8:30pm / clasificatoria",admin:true,async execute(ctx){
 if(!ctx.chat.endsWith("@g.us"))return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ Ese comando solo se usa en un grupo.");
 const cmd=ctx.commandName.toLowerCase(),mode=modes[cmd]?cmd:aliases[cmd];if(!mode)return;
 const raw=ctx.text.trim();let time="",format=raw;
 if(raw.includes("/")){const[a,...rest]=raw.split("/");time=parseTime(a.trim());format=rest.join("/").trim();}
 else{const first=raw.split(/\s+/)[0]||"",parsed=parseTime(first);if(parsed){time=parsed;format=raw.slice(first.length).trim();}}
 const match={id:randomUUID(),mode,time,format,players:[] as string[],subs:[] as string[],createdAt:Date.now()};db.setGroupFeature(ctx.chat,"freefire_match",match);
 const title=`🎮 𝗙𝗥𝗘𝗘 𝗙𝗜𝗥𝗘 · *${mode.toUpperCase()}*`;
 let body=`╭─── ୨୧ ───╮\n${title}\n╰─── ୨୧ ───╯\n`;
 if(time)body+=`⏱️ Horario: ${time}\n`;if(format)body+=`🦢 Modalidad: *${format.toUpperCase()}*\n`;
 body+=`\n╭─ 🥷 𝗝𝗨𝗚𝗔𝗗𝗢𝗥𝗘𝗦 · 0/${modes[mode].players} ─╮\n`;
 const squads=Math.ceil(modes[mode].players/4);for(let s=0;s<squads;s++){if(squads>1)body+=`\n𝗘𝗦𝗖𝗨𝗔𝗗𝗥𝗔 ${s+1}\n`;for(let i=s*4;i<Math.min((s+1)*4,modes[mode].players);i++)body+=`> 🥷 —\n`;}
 body+=`\n╭─ 🫧 𝗦𝗨𝗣𝗟𝗘𝗡𝗧𝗘𝗦 · 0/4 ─╮\n`;for(let i=0;i<4;i++)body+=`> 🫧 —\n`;body+=`╰────────────────╯`;
 await ctx.client.sendMessage(ctx.chat,{replyButtons:{body,footer:"ᗜᗜ ׂ₎ 𝗔𝗿𝗹𝗲𝘁𝘁𝗲 · 𝗙𝗙",buttons:[{id:`${ctx.prefix}ffplayer`,text:"🥷 Jugador"},{id:`${ctx.prefix}ffsub`,text:"🫧 Suplente"},{id:`${ctx.prefix}ffleave`,text:"🚪 Salir"},{id:`${ctx.prefix}ffclear`,text:"🧹 Limpiar"}]}},{quoted:ctx.msg});
}};export default command;
