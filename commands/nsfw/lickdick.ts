import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["lickdick"],
  description: "Lamer polla",
  example: "lickdick @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "lickdick");
  }
};
