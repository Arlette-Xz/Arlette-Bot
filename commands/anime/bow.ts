import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bow"],
  description: "Hacer una reverencia",
  example: "bow @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bow");
  }
};
