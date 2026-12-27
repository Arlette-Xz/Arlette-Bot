import { db } from "#db";
import { formatCoins, parseAmount, SHOP_ITEMS, title } from "../../client/economy.ts";

export default {
  command: ["buy", "comprar"],
  description: "Compra artículos coleccionables en la tienda del grupo.",
  example: "buy cupcake 2",
  async execute(ctx: Context) {
    const query = String(ctx.args[0] || "").toLowerCase();
    const item = SHOP_ITEMS.find((entry) => entry.id === query);
    if (!item) {
      return ctx.reply(`🎀 Indica el ID de un artículo.\n> Usa *${ctx.prefix}shop* para ver la tienda.`);
    }

    const quantity = parseAmount(ctx.args[1] || "1", 1_000_000);
    if (!quantity || quantity > 100) return ctx.reply("🎀 La cantidad debe ser un número entre 1 y 100.");

    const total = item.price * quantity;
    const wallet = db.getCoin(ctx.chat, ctx.senderJid);
    if (wallet < total) {
      return ctx.reply(`🍰 No tienes suficientes Sweets. Necesitas *${formatCoins(total)}* y tienes *${formatCoins(wallet)}*.`);
    }

    db.setCoin(ctx.chat, ctx.senderJid, wallet - total);
    const owned = db.addInventory(ctx.chat, ctx.senderJid, item.id, quantity);
    return ctx.reply(
      `${title("Compra realizada")}\n\n` +
        `🛍️ Compraste *${quantity} ${item.name}* por *${formatCoins(total)} Sweets*.\n` +
        `> En tu colección: *${owned}*`
    );
  }
};
