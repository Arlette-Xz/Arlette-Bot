import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["cry"],
  description: "Llorar",
  example: "cry @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "cry");
  }
};
