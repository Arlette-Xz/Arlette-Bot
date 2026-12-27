import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["spit"],
  description: "Escupir",
  example: "spit @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "spit");
  }
};
