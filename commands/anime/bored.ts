import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bored"],
  description: "Estar aburrido",
  example: "bored @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bored");
  }
};
