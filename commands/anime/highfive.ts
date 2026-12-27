import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["highfive"],
  description: "Chocar los cinco",
  example: "highfive @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "highfive");
  }
};
