import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sad"],
  description: "Sentirse triste",
  example: "sad @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sad");
  }
};
