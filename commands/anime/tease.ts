import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["tease"],
  description: "Molestar juguetonamente",
  example: "tease @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "tease");
  }
};
