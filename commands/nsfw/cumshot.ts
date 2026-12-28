import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["cumshot"],
  description: "Corrida",
  example: "cumshot @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "cumshot");
  }
};
