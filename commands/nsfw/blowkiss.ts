import type { Context } from "#context";
import { sendNsfwReaction } from "../../client/nsfw.ts";

export default {
  command: ["nsfwblowkiss"],
  description: "Envía una reacción anime de beso al aire.",
  example: "nsfwblowkiss @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "blowkiss");
  }
};
