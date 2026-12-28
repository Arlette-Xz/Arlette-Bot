import type { Context } from "#context";
import { db } from "#db";

export default {
  command: ["nsfw"],
  description: "Activa o desactiva las reacciones sugerentes no explícitas del grupo.",
  example: "nsfw on",
  admin: true,
  execute(ctx: Context) {
    const option = String(ctx.args[0] || "").trim().toLowerCase();
    if (!option) {
      const state = ctx.group.nsfw ? "activadas" : "desactivadas";
      return ctx.reply(
        `🔞 Las reacciones de esta categoría están *${state}*.\n` +
          `> Usa *${ctx.prefix}nsfw on* o *${ctx.prefix}nsfw off*.`
      );
    }

    if (["on", "activar", "1"].includes(option)) {
      if (ctx.group.nsfw) return ctx.reply("🔞 Las reacciones ya están *activadas* en este grupo.");
      db.setGroupSetting(ctx.chat, "nsfw", true);
      return ctx.reply("🔞 Reacciones sugerentes activadas para este grupo.");
    }

    if (["off", "desactivar", "0"].includes(option)) {
      if (!ctx.group.nsfw) return ctx.reply("🔞 Las reacciones ya están *desactivadas* en este grupo.");
      db.setGroupSetting(ctx.chat, "nsfw", false);
      return ctx.reply("🔞 Reacciones desactivadas para este grupo.");
    }

    return ctx.reply(`🔞 Usa *${ctx.prefix}nsfw on* o *${ctx.prefix}nsfw off*.`);
  }
};
