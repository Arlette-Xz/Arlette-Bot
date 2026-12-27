import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["scold"],
  description: "Regañar a alguien",
  example: "scold @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "scold");
  }
};
