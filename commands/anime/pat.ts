import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["pat"],
  description: "Acariciar la cabeza",
  example: "pat @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "pat");
  }
};
