import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["bukkake"],
  description: "Eyaculación múltiple sobre alguien",
  example: "bukkake @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "bukkake");
  }
};
