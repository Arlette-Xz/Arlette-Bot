import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["smoke"],
  description: "Fumar",
  example: "smoke @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "smoke");
  }
};
