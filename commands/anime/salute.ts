import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["salute"],
  description: "Hacer un saludo militar",
  example: "salute @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "salute");
  }
};
