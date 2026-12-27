import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["lick"],
  description: "Lamer",
  example: "lick @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "lick");
  }
};
