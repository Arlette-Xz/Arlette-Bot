import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["whip"],
  description: "Hacer una coreografía con un látigo de utilería",
  example: "whip @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "whip");
  }
};
