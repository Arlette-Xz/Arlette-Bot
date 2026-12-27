import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["kiss"],
  description: "Besar",
  example: "kiss @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "kiss");
  }
};
