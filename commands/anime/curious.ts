import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["curious"],
  description: "Sentir curiosidad",
  example: "curious @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "curious");
  }
};
