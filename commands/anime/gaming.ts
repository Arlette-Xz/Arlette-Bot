import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["gaming"],
  description: "Jugar videojuegos",
  example: "gaming @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "gaming");
  }
};
