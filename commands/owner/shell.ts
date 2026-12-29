import { exec } from "node:child_process";

const MAX_OUTPUT = 12000;
const CHUNK = 3000;

export default {
  command: ["r"],
  description: "Ejecuta comandos del sistema",
  example: "r ls",
  owner: true,
  async execute(melody: any) {
    const input = melody.text;

    if (!input) {
      return melody.reply("ᗜᗜ ׂ₎🖥️ິㅤ࣭ㅤׄㅤ `𝗜ngresa` un comando del sistema.");
    }

    const result = await new Promise<{ error: Error | null; stdout: string; stderr: string }>((resolve) => {
      exec(input, { timeout: 30_000, maxBuffer: 256 * 1024 }, (error, stdout, stderr) => {
        resolve({ error, stdout, stderr });
      });
    });

    const output =
      [result.stdout.trim(), result.stderr.trim(), result.error ? `Error: ${result.error.message}` : ""]
        .filter(Boolean)
        .join("\n\n") || "(sin salida)";

    const cut = output.length > MAX_OUTPUT ? `${output.slice(0, MAX_OUTPUT)}\n\n[Salida truncada]` : output;
    const title = result.error ? "`𝗘rror`" : "`𝗧erminal`";

    for (let i = 0; i < cut.length; i += CHUNK) {
      await melody.reply(`ᗜᗜ ׂ₎🖥️ິㅤ࣭ㅤׄㅤ ${title}\n\n${cut.slice(i, i + CHUNK)}`);
    }
  }
};
