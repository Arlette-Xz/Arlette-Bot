import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sleep"],
  description: "Dormir",
  example: "sleep @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sleep");
  }
};
