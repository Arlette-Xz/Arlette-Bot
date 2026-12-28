import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["lickpussy"],
  description: "Lamer un coño",
  example: "lickpussy @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "lickpussy");
  }
};
