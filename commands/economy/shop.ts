import { db } from "#db";
import { formatCoins, SHOP_ITEMS, title } from "../../client/economy.ts";

export default {
  command: ["shop", "tienda"],
  description: "Muestra los artículos coleccionables disponibles en la tienda.",
  example: "shop",
  execute(ctx: Context) {
    const items = SHOP_ITEMS.map((item) => {
      const owned = db.getInventory(ctx.chat, ctx.senderJid, item.id);
      return `✧ ${item.name} · *${formatCoins(item.price)} Sweets*\n> ID: \`${item.id}\` · Tienes: *${owned}*`;
    });

    return ctx.reply(
      `${title("Tienda del grupo")}\n\n` +
        `${items.join("\n\n")}\n\n` +
        `> Comprar: *${ctx.prefix}buy cupcake 2*`
    );
  }
};
