import type { Context } from "#context";
import { sendNsfwReaction } from "../../client/nsfw.ts";

export default {
  command: ["nsfwhug"],
  description: "Envía una reacción anime de abrazo.",
  example: "nsfwhug @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "hug");
  }
};
