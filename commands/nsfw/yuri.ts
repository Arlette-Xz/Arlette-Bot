import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["yuri"],
  description: "Tijeras",
  example: "yuri @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "yuri");
  }
};
