import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["grope"],
  description: "Nalgas",
  example: "grope @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "grope");
  }
};
