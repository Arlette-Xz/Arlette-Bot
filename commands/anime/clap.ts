import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["clap"],
  description: "Aplaudir",
  example: "clap @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "clap");
  }
};
