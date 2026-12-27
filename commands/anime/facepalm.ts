import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["facepalm"],
  description: "Hacer facepalm",
  example: "facepalm @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "facepalm");
  }
};
