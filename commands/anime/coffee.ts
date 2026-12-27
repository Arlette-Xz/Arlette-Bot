import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["coffee"],
  description: "Tomar café",
  example: "coffee @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "coffee");
  }
};
