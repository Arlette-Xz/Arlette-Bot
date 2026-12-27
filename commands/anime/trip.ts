import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["trip"],
  description: "Tropezar",
  example: "trip @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "trip");
  }
};
