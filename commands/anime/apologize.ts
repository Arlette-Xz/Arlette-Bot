import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["apologize"],
  description: "Pedir perdón",
  example: "apologize @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "apologize");
  }
};
