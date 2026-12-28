import type { Context } from "#context";
import { sendNsfwReaction } from "#nsfw";

export default {
  command: ["thighjob"],
  description: "Sexo entre muslos",
  example: "thighjob @usuario",
  async execute(ctx: Context) {
    await sendNsfwReaction(ctx, "thighjob");
  }
};
