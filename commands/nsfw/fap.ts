import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["fap"],
  description: "Paja",
  example: "fap @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "fap");
  }
};
