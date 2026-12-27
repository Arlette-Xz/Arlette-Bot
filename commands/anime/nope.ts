import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["nope"],
  description: "Negar con firmeza",
  example: "nope @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "nope");
  }
};
