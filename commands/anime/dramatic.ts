import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["dramatic"],
  description: "Actuar con dramatismo",
  example: "dramatic @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "dramatic");
  }
};
