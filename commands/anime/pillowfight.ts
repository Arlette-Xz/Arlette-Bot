import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["pillowfight"],
  description: "Guerra de almohadas",
  example: "pillowfight @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "pillowfight");
  }
};
