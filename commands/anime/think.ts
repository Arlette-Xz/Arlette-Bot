import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["think"],
  description: "Pensar",
  example: "think @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "think");
  }
};
