import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["call"],
  description: "Hacer una llamada",
  example: "call @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "call");
  }
};
