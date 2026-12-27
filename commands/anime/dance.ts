import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["dance"],
  description: "Bailar",
  example: "dance @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "dance");
  }
};
