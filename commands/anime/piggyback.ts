import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["piggyback"],
  description: "Llevar a alguien a cuestas",
  example: "piggyback @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "piggyback");
  }
};
