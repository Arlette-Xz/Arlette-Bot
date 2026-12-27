import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sick"],
  description: "Estar enfermo",
  example: "sick @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sick");
  }
};
