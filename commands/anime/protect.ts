import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["protect"],
  description: "Proteger a alguien",
  example: "protect @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "protect");
  }
};
