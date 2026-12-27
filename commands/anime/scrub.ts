import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["scrub"],
  description: "Frotar / Restregar",
  example: "scrub @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "scrub");
  }
};
