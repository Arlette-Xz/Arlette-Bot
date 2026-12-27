import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["cook"],
  description: "Cocinar",
  example: "cook @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "cook");
  }
};
