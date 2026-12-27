import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["heat"],
  description: "Sentir calor",
  example: "heat @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "heat");
  }
};
