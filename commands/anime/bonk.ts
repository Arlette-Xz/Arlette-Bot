import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["bonk"],
  description: "Golpear en la cabeza por travesura",
  example: "bonk @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "bonk");
  }
};
