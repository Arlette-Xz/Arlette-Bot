import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["smug"],
  description: "Mostrarse presumido",
  example: "smug @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "smug");
  }
};
