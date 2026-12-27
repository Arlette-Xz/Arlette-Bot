import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["tiptoe"],
  description: "Caminar de puntillas",
  example: "tiptoe @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "tiptoe");
  }
};
