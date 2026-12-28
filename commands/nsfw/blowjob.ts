import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["blowjob"],
  description: "Mamar",
  example: "blowjob @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "blowjob");
  }
};
