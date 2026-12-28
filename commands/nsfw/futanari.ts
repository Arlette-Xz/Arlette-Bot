import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["futanari"],
  description: "Hermafrodita hentai",
  example: "futanari @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "futanari");
  }
};
