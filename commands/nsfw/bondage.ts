import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["bondage"],
  description: "Ataduras eróticas",
  example: "bondage @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "bondage");
  }
};
