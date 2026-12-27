import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["spin"],
  description: "Dar una vuelta de emoción",
  example: "spin @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "spin");
  }
};
