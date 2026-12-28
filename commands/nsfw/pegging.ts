import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["pegging"],
  description: "Penetración con arnés",
  example: "pegging @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "pegging");
  }
};
