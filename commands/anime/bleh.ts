import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bleh"],
  description: "Sacar la lengua",
  example: "bleh @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bleh");
  }
};
