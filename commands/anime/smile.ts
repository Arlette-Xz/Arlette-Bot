import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["smile"],
  description: "Sonreír",
  example: "smile @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "smile");
  }
};
