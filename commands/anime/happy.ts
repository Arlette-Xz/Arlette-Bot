import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["happy"],
  description: "Sentirse feliz",
  example: "happy @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "happy");
  }
};
