import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["impregnate"],
  description: "Dejar embarazada",
  example: "impregnate @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "impregnate");
  }
};
