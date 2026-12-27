import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["cringe"],
  description: "Sentir vergüenza ajena",
  example: "cringe @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "cringe");
  }
};
