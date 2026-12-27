import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["hug"],
  description: "Abrazar",
  example: "hug @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "hug");
  }
};
