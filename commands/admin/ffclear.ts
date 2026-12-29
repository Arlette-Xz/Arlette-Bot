import type { Command } from "#context";
import { db } from "#db";
const command: Command = {
  command: ["ffclear"],
  description: "Limpia la lista de la sala Free Fire activa.",
  admin: true,
  async execute(ctx) {
    const match = db.getGroupFeature<{ mode?: string; createdAt?: number; players?: string[]; subs?: string[] }>(ctx.chat, "freefire_match");
    if (!match?.mode || !match.players || !match.subs || Date.now() - (match.createdAt || 0) > 72 * 60 * 60 * 1000) return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No hay una sala activa que limpiar.");
    db.setGroupFeature(ctx.chat, "freefire_match", { ...match, players: [], subs: [] });
    await ctx.reply("ᗜᗜ ׂ₎🧹ິㅤ࣭ㅤׄㅤ Lista de la sala limpia.");
  }
};
export default command;
