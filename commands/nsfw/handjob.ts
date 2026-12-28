import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["handjob"],
  description: "Paja manual",
  example: "handjob @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "handjob");
  }
};
