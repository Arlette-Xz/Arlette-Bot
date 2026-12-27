import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["eat"],
  description: "Comer",
  example: "eat @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "eat");
  }
};
