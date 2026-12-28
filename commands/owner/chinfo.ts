const CHANNEL_REGEX = /(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([0-9A-Za-z_-]+)/i;

export default {
  command: ["canal", "idcanal", "newsletter", "chinfo"],
  description: "Obtiene el ID, nombre y datos de un canal de WhatsApp mediante su enlace",
  example: "canal https://whatsapp.com/channel/0029Va...",
  owner: true,
  async execute(melody) {
    const quotedText =
      melody.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
      melody.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
      "";

    const source = melody.text || quotedText;
    const match = source.match(CHANNEL_REGEX);

    if (!match) {
      return melody.reply(
        `◈ Ingresa o responde a un enlace valido de canal.\n› *Ejemplo:* ${melody.prefix}canal https://whatsapp.com/channel/0029Va...`
      );
    }

    const inviteCode = match[1];
    const sock = melody.client as any;

    if (typeof sock.newsletterMetadata !== "function") {
      return melody.reply("◈ Esta version de Baileys no soporta consultas de canales.");
    }

    try {
      const meta = await sock.newsletterMetadata("invite", inviteCode);

      if (!meta || !meta.id) {
        return melody.reply("◈ No se encontro informacion para ese enlace o el canal fue eliminado.");
      }

      const name = meta.name || meta.thread_metadata?.name?.text || "Sin nombre";
      const desc = meta.description || meta.thread_metadata?.description?.text || "Sin descripcion";
      const subscribers = meta.subscribers ?? meta.thread_metadata?.subscribers_count ?? "Oculto";
      const state = meta.state?.type || meta.state || "ACTIVE";
      const verified = meta.verification === "VERIFIED" || meta.thread_metadata?.verification === "VERIFIED" ? "Si" : "No";
      const createdAt = meta.creation_time
        ? new Date(Number(meta.creation_time) * 1000).toLocaleDateString("es-MX")
        : "Desconocida";

      const info = `*Informacion del Canal* ✦

› *Nombre:* ${name}
› *ID:* \`${meta.id}\`
› *Codigo:* ${inviteCode}
› *Seguidores:* ${subscribers}
› *Verificado:* ${verified}
› *Estado:* ${state}
› *Creacion:* ${createdAt}
› *Descripcion:* ${desc}`;

      await melody.reply(info);
    } catch {
      await melody.reply("◈ No se pudo obtener la metadata del canal (enlace invalido o sin acceso).");
    }
  }
};
