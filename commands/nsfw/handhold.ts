import type { Context } from "#context";
import { sendNsfwReaction } from "../../client/nsfw.ts";

export default {
  command: ["nsfwhandhold"],
  description: "Envía una reacción anime de tomarse de las manos.",
  example: "nsfwhandhold @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "handhold");
  }
};
