import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["cuddle"],
  description: "Acurrucarse",
  example: "cuddle @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "cuddle");
  }
};
