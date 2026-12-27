import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["scream"],
  description: "Gritar",
  example: "scream @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "scream");
  }
};
