import type { Context } from "#context";
import { sendNsfwReaction } from "../../client/nsfw.ts";

export default {
  command: ["nsfwcuddle"],
  description: "Envía una reacción anime de cariño y cercanía.",
  example: "nsfwcuddle @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "cuddle");
  }
};
