import fs from "node:fs/promises";
import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { writeExif } from "#stickers";
import { settings } from "#settings";
import { db } from "#db";

const stickerMetaStore: Map<string, { pack: string; author: string }> =
  ((globalThis as any).__arletteStickerMeta ??= new Map());

export default {
  command: ["brat", "sbrat", "bratsticker"],
  description: "Genera un sticker estilo Brat con texto.",
  example: "brat Hola",
  async execute(melody: any) {
    const { client: sock, chat, msg, text } = melody;
    const input = String(text ?? melody.args?.join(" ") ?? "").trim();

    if (!input) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el texto para generar el sticker brat.`
      );
    }

    const senderCandidate =
      melody.senderJid || melody.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const resolved = await UserJid(sock, chat, senderCandidate);
    const candidateIsLid = isLidUser(senderCandidate);
    const resolvedPnIsKnown =
      Boolean(resolved.pn) &&
      (!candidateIsLid || normalizeNumber(resolved.pn) !== normalizeNumber(senderCandidate));
    const userKey = resolvedPnIsKnown ? resolved.pn : resolved.lid || senderCandidate;

    const dbUser = db.hasUser(userKey) ? db.getUser(userKey) : null;
    const storeMeta = stickerMetaStore.get(userKey) || null;

    const hasSavedMeta = Boolean(dbUser?.stickerPack || dbUser?.stickerAuthor || storeMeta);
    const packname = hasSavedMeta
      ? dbUser?.stickerPack || storeMeta?.pack || ""
      : settings.name;
    const author = hasSavedMeta
      ? dbUser?.stickerAuthor || storeMeta?.author || ""
      : dbUser?.pushName || melody.user?.pushName || msg?.pushName || "Usuario";

    let tmpOut = "";

    try {
      const apiRes = await fetch(
        `${settings.apis.stephany.url}/tools/brat?text=${encodeURIComponent(input)}`,
        {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(20_000)
        }
      );

      if (!apiRes.ok) throw new Error(`HTTP ${apiRes.status}`);

      const json = await apiRes.json();
      const imageUrl = json?.result?.url;
      if (!json?.status || !imageUrl || typeof imageUrl !== "string") {
        throw new Error("No se pudo generar la imagen brat");
      }

      const imgRes = await fetch(imageUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(20_000)
      });

      if (!imgRes.ok) throw new Error(`Image HTTP ${imgRes.status}`);

      const buffer = Buffer.from(await imgRes.arrayBuffer());
      if (buffer.length < 512) {
        throw new Error("La imagen recibida está vacía o incompleta");
      }

      tmpOut = await writeExif(
        { mimetype: String(json?.result?.mimetype || "image/png"), data: buffer },
        { packname, author }
      );

      const stickerBuffer = await fs.readFile(tmpOut);
      await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
    } catch (err: any) {
      melody
        .reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Error al generar brat: ${err?.message || "desconocido"}`)
        .catch(() => {});
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
