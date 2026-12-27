import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["run"],
  description: "Correr",
  example: "run @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "run");
  }
};
