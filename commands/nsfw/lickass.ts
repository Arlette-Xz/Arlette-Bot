import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["lickass"],
  description: "Lamer culo",
  example: "lickass @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "lickass");
  }
};
