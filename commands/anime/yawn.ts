import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["yawn"],
  description: "Bostezar",
  example: "yawn @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "yawn");
  }
};
