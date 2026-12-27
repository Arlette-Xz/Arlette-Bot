import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["boop"],
  description: "Dar un toquecito en la nariz",
  example: "boop @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "boop");
  }
};
