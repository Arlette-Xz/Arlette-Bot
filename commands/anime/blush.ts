import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["blush"],
  description: "Sonrojarse",
  example: "blush @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "blush");
  }
};
