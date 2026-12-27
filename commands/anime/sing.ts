import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sing"],
  description: "Cantar",
  example: "sing @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sing");
  }
};
