import type { Context as BotContext } from "#context";

declare global {
  type Context = BotContext;
}

export {};
