export default {
  command: ["owner", "creadora", "creador", "dueña", "dev"],
  description: "Muestra el contacto de la creadora del bot.",
  example: "owner",
  async execute(ctx: Context) {
    const { client: sock, chat, msg, settings } = ctx;
    const s = settings as any;

    const rawList = s?.owners ?? s?.owner ?? [];
    const firstEntry = Array.isArray(rawList) ? rawList[0] : rawList;
    const rawNumber = Array.isArray(firstEntry) ? firstEntry[0] : firstEntry;
    const ownerNumber = String(rawNumber || "").replace(/[^0-9]/g, "");

    if (!ownerNumber) {
      return ctx.reply("🎀 No se encontró ningún número de owner configurado en `settings`.");
    }

    const ownerName = (
      (Array.isArray(firstEntry) && firstEntry[1]) ||
      s?.dev ||
      "Melody"
    ).trim();
    const botName = (s?.name || "Arlette-Bot").trim();

    const vcard = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${ownerName}`,
      `ORG:${botName};`,
      `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
      "END:VCARD"
    ].join("\n");

    await sock.sendMessage(
      chat,
      {
        contacts: {
          displayName: ownerName,
          contacts: [{ vcard }]
        }
      },
      { quoted: msg }
    );
  }
};
