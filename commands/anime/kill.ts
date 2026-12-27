import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["kill"],
  description: "Escena dramática de anime",
  example: "kill @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "kill");
  }
};
