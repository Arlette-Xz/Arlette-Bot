import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["seduce"],
  description: "Intentar seducir",
  example: "seduce @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "seduce");
  }
};
