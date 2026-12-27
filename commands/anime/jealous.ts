import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["jealous"],
  description: "Ponerse celoso",
  example: "jealous @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "jealous");
  }
};
