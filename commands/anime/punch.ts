import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["punch"],
  description: "Dar un puñetazo",
  example: "punch @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "punch");
  }
};
