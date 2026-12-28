import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["sixnine"],
  description: "Hacer un 69",
  example: "sixnine @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "sixnine");
  }
};
