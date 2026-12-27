import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["comfort"],
  description: "Consolar",
  example: "comfort @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "comfort");
  }
};
