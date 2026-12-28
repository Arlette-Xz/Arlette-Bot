import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["creampie"],
  description: "Corrida interna",
  example: "creampie @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "creampie");
  }
};
