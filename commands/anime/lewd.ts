import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["lewd"],
  description: "Sonrojarse por una situación sugerente",
  example: "lewd @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "lewd");
  }
};
