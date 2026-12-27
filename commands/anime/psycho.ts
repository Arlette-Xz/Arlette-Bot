import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["psycho"],
  description: "Interpretar un personaje misterioso",
  example: "psycho @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "psycho");
  }
};
