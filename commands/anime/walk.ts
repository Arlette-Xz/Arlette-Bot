import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["walk"],
  description: "Caminar",
  example: "walk @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "walk");
  }
};
