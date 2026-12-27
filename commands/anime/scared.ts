import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["scared"],
  description: "Sentirse asustado",
  example: "scared @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "scared");
  }
};
