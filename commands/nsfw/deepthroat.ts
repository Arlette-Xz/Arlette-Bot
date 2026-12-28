import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["deepthroat"],
  description: "Garganta profunda",
  example: "deepthroat @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "deepthroat");
  }
};
