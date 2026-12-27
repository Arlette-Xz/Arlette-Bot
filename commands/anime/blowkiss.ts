import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["blowkiss"],
  description: "Lanzar un beso",
  example: "blowkiss @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "blowkiss");
  }
};
