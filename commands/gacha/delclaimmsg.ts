import type { Command } from "#context";import { db } from "#db";
const command:Command={command:["delclaimmsg","resetclaimmsg"],description:"Restablece tu mensaje de reclamo.",async execute(ctx){db.setGachaClaimMessage(ctx.senderJid,"");await ctx.reply("ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Restablecí tu mensaje personalizado de reclamo.");}};export default command;
