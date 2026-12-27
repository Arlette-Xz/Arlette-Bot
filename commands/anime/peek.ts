import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["peek"],
  description: "Espiar",
  example: "peek @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "peek");
  }
};
