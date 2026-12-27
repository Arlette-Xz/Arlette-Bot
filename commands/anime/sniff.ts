import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sniff"],
  description: "Olfatear",
  example: "sniff @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sniff");
  }
};
