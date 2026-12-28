import type { Context } from "#context";
import { sendNsfwReaction } from "../../client/nsfw.ts";

export default {
  command: ["nsfwkisscheek"],
  description: "Envía una reacción anime de beso en la mejilla.",
  example: "nsfwkisscheek @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "kisscheek");
  }
};
