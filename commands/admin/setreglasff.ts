import { downloadContentFromMessage } from "baileys";
import type { Command } from "#context";
import { db } from "#db";
const command: Command = {
  command: ["setreglasff", "setreglas"], description: "Configura texto o imagen de reglas FF para este grupo.", admin: true,
  async execute(ctx) {
    const raw: any = ctx.msg.message;
    const info = raw?.extendedTextMessage?.contextInfo;
    const quoted = info?.quotedMessage;
    const image = raw?.imageMessage || quoted?.imageMessage;
    const existing = db.getGroupFeature<{ text?: string; image?: string }>(ctx.chat, "freefire_rules") || { text: "", image: "" };
    const text = (ctx.text || raw?.imageMessage?.caption || "").trim();
    if (!image && !text) return ctx.reply(`ᗜᗜ ׂ₎🎵ິㅤ࣭ㅤׄㅤ Escribe *${ctx.prefix}setreglasff <reglas>* o responde a una foto con ese comando.`);
    let imageBase64 = existing.image || "";
    if (image) {
      try {
        const stream = await downloadContentFromMessage(image, "image");
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(Buffer.from(chunk));
        imageBase64 = Buffer.concat(chunks).toString("base64");
      } catch { return ctx.reply("ᗜᗜ ׂ₎🪞ິㅤ࣭ㅤׄㅤ No pude guardar esa imagen; intenta enviarla otra vez."); }
    }
    db.setGroupFeature(ctx.chat, "freefire_rules", { text: text || existing.text || "", image: imageBase64 });
    await ctx.reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Reglas de FF actualizadas.\n> 🩰 Texto: ${text ? "guardado" : existing.text ? "sin cambios" : "vacío"}\n> 🖼️ Imagen: ${image ? "actualizada" : imageBase64 ? "sin cambios" : "sin imagen"}`);
  }
}; export default command;
