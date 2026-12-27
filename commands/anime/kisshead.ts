import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["kisshead"],
  description: "Besar en la cabeza",
  example: "kisshead @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "kisshead");
  }
};
