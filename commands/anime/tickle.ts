import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["tickle"],
  description: "Hacer cosquillas",
  example: "tickle @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "tickle");
  }
};
