import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["wink"],
  description: "Guiñar el ojo",
  example: "wink @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "wink");
  }
};
