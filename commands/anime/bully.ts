import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bully"],
  description: "Molestar en tono juguetón",
  example: "bully @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bully");
  }
};
