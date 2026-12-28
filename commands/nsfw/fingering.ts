import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["fingering"],
  description: "Dedear",
  example: "fingering @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "fingering");
  }
};
