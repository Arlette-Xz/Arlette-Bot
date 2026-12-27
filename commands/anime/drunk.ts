import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["drunk"],
  description: "Estar borracho",
  example: "drunk @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "drunk");
  }
};
