import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["shy"],
  description: "Sentir timidez",
  example: "shy @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "shy");
  }
};
