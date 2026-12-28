import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["spank"],
  description: "Nalgada",
  example: "spank @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "spank");
  }
};
