import fs from "node:fs/promises";
import { UserJid, isLidUser, normalizeNumber } from "#helper";
import { writeExif } from "#stickers";
import { settings } from "#settings";
import { db } from "#db";

const stickerMetaStore: Map<string, { pack: string; author: string }> =
  ((globalThis as any).__arletteStickerMeta ??= new Map());

export default {
  command: ["bratv", "bratvideo", "sbratv"],
  description: "Genera un sticker animado estilo Brat con texto.",
  example: "bratv Hola",
  async execute(melody: any) {
    const { client: sock, chat, msg, text } = melody;
    const input = String(text ?? melody.args?.join(" ") ?? "").trim();

    if (!input) {
      return melody.reply(
        `ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ \`𝗜ngresa\` el texto para generar el sticker brat animado.`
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
        `${settings.apis.stellarwa.url}/tools/bratvideo?text=${encodeURIComponent(input)}&format=mp4&key=${settings.apis.stellarwa.key}`,
        {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(30_000)
        }
      );

      if (!apiRes.ok) throw new Error(`HTTP ${apiRes.status}`);

      const contentType = apiRes.headers.get("content-type") ?? "";
      if (contentType.includes("application/json") || contentType.includes("text/html")) {
        throw new Error("La respuesta no es un video válido");
      }

      const buffer = Buffer.from(await apiRes.arrayBuffer());
      if (buffer.length < 1024) {
        throw new Error("El video recibido está vacío o incompleto");
      }

      tmpOut = await writeExif(
        { mimetype: "video/mp4", data: buffer },
        { packname, author }
      );

      const stickerBuffer = await fs.readFile(tmpOut);
      await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: msg });
    } catch (err: any) {
      melody
        .reply(`ᗜᗜ ׂ₎🎀ິㅤ࣭ㅤׄㅤ Error al generar bratv: ${err?.message || "desconocido"}`)
        .catch(() => {});
    } finally {
      if (tmpOut) await fs.rm(tmpOut, { force: true }).catch(() => {});
    }
  }
};
