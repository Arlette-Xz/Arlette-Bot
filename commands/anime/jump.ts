import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["jump"],
  description: "Saltar",
  example: "jump @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "jump");
  }
};
