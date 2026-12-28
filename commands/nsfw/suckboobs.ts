import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["suckboobs"],
  description: "Chupar tetas",
  example: "suckboobs @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "suckboobs");
  }
};
