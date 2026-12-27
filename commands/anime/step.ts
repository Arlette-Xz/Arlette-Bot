import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["step"],
  description: "Pisar",
  example: "step @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "step");
  }
};
