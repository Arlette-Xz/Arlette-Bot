import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["study"],
  description: "Estudiar",
  example: "study @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "study");
  }
};
