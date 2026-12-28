import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["anal"],
  description: "Anal",
  example: "anal @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "anal");
  }
};
