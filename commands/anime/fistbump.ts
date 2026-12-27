import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["fistbump"],
  description: "Chocar puños",
  example: "fistbump @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "fistbump");
  }
};
