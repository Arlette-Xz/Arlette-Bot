import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["celebrate"],
  description: "Celebrar con alguien",
  example: "celebrate @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "celebrate");
  }
};
