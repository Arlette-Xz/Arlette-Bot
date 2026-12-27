import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["draw"],
  description: "Dibujar",
  example: "draw @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "draw");
  }
};
