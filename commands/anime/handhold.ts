import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["handhold"],
  description: "Tomarse de las manos",
  example: "handhold @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "handhold");
  }
};
