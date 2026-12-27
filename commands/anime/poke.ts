import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["poke"],
  description: "Dar un toque con el dedo",
  example: "poke @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "poke");
  }
};
