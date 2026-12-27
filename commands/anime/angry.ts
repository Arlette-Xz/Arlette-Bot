import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["angry"],
  description: "Sentirse enojado",
  example: "angry @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "angry");
  }
};
