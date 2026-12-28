import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["cum"],
  description: "Venirse",
  example: "cum @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "cum");
  }
};
