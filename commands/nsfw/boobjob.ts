import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["boobjob"],
  description: "Rusa",
  example: "boobjob @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "boobjob");
  }
};
