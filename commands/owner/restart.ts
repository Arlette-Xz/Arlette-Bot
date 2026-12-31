import { spawn } from "node:child_process";

export default {
  command: ["restart", "reiniciar"],
  description: "Reinicia el bot de forma segura",
  example: "restart",
  owner: true,
  async execute(melody: any) {
    if (typeof process.send === "function") {
      await melody.reply("Reiniciando el bot con el supervisor…");
      setTimeout(() => process.send?.({ type: "restart" }), 500).unref();
      return;
    }

    // Primer reinicio desde una versión antigua sin supervisor.
    const entry = process.argv[1];
    if (!entry) return melody.reply("No pude detectar el archivo de inicio del bot.");

    const supervisor = spawn(process.execPath, [...process.execArgv, entry], {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        ARLETTE_SUPERVISED: "",
        ARLETTE_BOOT_DELAY_MS: "6000",
        ARLETTE_NOTIFY_CHAT: String(melody.chat)
      }
    });

    supervisor.once("error", async (err) => {
      console.error("No se pudo iniciar el supervisor:", err);
      await melody.reply("No pude iniciar el supervisor; el bot sigue activo. Revisa los logs del hosting.");
    });
    supervisor.once("spawn", async () => {
      supervisor.unref();
      await melody.reply("Activando el supervisor y reiniciando el bot. Puede tardar unos segundos en volver.");
      setTimeout(() => process.kill(process.pid, "SIGTERM"), 500).unref();
    });
  }
};
