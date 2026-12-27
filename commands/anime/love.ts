import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["love"],
  description: "Sentir amor",
  example: "love @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "love");
  }
};
