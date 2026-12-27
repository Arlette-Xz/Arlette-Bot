import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["wave"],
  description: "Saludar con la mano",
  example: "wave @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "wave");
  }
};
