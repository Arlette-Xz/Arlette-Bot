import type { Context } from "#context";
import { sendAnimeReaction } from "#anime";

export default {
  command: ["sneeze"],
  description: "Estornudar",
  example: "sneeze @usuario",
  async execute(ctx: Context) {
    await sendAnimeReaction(ctx, "sneeze");
  }
};
