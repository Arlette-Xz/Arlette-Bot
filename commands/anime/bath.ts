import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bath"],
  description: "Darse un baño",
  example: "bath @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bath");
  }
};
