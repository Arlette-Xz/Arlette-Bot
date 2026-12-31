export default {
  command: ["restart", "reiniciar"],
  description: "Reinicia el bot de forma segura",
  example: "restart",
  owner: true,
  async execute(melody: any) {
    if (typeof process.send !== "function") {
      return melody.reply("No hay supervisor activo para reiniciar el bot.");
    }

    await melody.reply("Reiniciando el bot ahora…");
    setTimeout(() => {
      process.send?.({ type: "restart" });
    }, 500).unref();
  }
};
