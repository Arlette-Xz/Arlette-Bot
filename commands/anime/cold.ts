import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["cold"],
  description: "Sentir frío",
  example: "cold @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "cold");
  }
};
