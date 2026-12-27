import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["kicked"],
  description: "Ser pateado",
  example: "kicked @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "kicked");
  }
};
