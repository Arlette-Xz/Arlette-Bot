import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["pout"],
  description: "Hacer pucheros",
  example: "pout @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "pout");
  }
};
