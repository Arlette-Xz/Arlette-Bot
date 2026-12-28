import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["facesitting"],
  description: "Sentarse en la cara",
  example: "facesitting @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "facesitting");
  }
};
