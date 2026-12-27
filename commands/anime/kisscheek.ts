import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["kisscheek"],
  description: "Dar un beso en la mejilla",
  example: "kisscheek @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "kisscheek");
  }
};
