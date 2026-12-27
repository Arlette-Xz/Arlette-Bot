import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["picnic"],
  description: "Hacer un picnic",
  example: "picnic @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "picnic");
  }
};
