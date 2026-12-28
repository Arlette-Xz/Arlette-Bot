import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["cummouth"],
  description: "Corrida en boca",
  example: "cummouth @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "cummouth");
  }
};
