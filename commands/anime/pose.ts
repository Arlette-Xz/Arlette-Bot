import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["pose"],
  description: "Hacer una pose",
  example: "pose @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "pose");
  }
};
