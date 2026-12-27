import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["slap"],
  description: "Dar una bofetada",
  example: "slap @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "slap");
  }
};
