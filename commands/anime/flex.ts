import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["flex"],
  description: "Presumir músculos",
  example: "flex @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "flex");
  }
};
