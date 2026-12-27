import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["thinkhard"],
  description: "Pensar intensamente",
  example: "thinkhard @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "thinkhard");
  }
};
