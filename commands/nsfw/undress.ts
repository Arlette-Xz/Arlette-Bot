import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["undress"],
  description: "Encuerar",
  example: "undress @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "undress");
  }
};
