import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bite"],
  description: "Morder",
  example: "bite @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bite");
  }
};
