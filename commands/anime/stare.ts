import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["stare"],
  description: "Mirar fijamente",
  example: "stare @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "stare");
  }
};
