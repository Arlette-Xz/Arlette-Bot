import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["fuck"],
  description: "Coger con alguien",
  example: "fuck @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "fuck");
  }
};
