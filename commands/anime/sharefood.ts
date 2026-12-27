import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sharefood"],
  description: "Compartir comida",
  example: "sharefood @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sharefood");
  }
};
