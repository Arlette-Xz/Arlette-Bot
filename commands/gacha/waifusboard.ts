import type { Command } from "#context";import { db } from "#db";import { ensureGachaCatalog } from "#gacha";
const command:Command={command:["waifusboard","waifustop","topwaifus","wtop"],description:"Ranking global de personajes por valor.",async execute(ctx){ensureGachaCatalog();const page=Math.max(1,Number.parseInt(ctx.args[0]||"1",10)||1);const size=10;const rows=db.getGachaCatalogValueTop(ctx.chat,size,(page-1)*size);if(!rows.length)return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No hay personajes en el catálogo.");const pages=Math.ceil(db.getGachaCatalogSize()/size);await ctx.reply(`ᗜᗜ ׂ₎🎴ິㅤ࣭ㅤׄㅤ 𝗧𝗼𝗽 𝗱𝗲 𝘃𝗮𝗹𝗼𝗿

${rows.map((c,i)=>`> ${((page-1)*size)+i+1}. *${c.name}* · ${c.value.toLocaleString()}`).join("\n")}

> Página *${page}* de *${pages}*`);}};export default command;
