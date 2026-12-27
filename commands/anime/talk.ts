import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["talk"],
  description: "Hablar",
  example: "talk @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "talk");
  }
};
