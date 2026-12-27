import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["laugh"],
  description: "Reír",
  example: "laugh @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "laugh");
  }
};
