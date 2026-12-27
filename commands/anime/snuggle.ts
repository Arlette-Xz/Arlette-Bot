import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["snuggle"],
  description: "Acurrucarse",
  example: "snuggle @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "snuggle");
  }
};
