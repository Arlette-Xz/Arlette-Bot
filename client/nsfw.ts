import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export async function sendNsfwReaction(ctx: Context, type: string): Promise<void> {
  if (!ctx.group?.nsfw) {
    await ctx.reply(
      `🔞 Esta categoría no se puede usar porque está desactivada en este grupo.\n` +
        `> Un administrador puede activarla con *${ctx.prefix}nsfw on*.`
    );
    return;
  }

  await sendAnimeReaction(ctx, type);
}
