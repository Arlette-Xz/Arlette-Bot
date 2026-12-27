import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["push"],
  description: "Empujar",
  example: "push @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "push");
  }
};
