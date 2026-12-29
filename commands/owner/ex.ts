import { createRequire } from "node:module";
import { formatWithOptions } from "node:util";
import { db } from "#db";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const require = createRequire(import.meta.url);
const INSPECT = { depth: 3, maxArrayLength: 50 };
const MAX_OUTPUT = 12000;
const CHUNK = 3000;

export default {
  command: ["e", "ex"],
  description: "Ejecuta JavaScript",
  example: "e chat",
  owner: true,
  async execute(melody: any) {
    const { client, msg, chat, args, text, commandName } = melody;

    const send = async (title: string, value: string) => {
      const output = value || "(sin salida)";
      const cut = output.length > MAX_OUTPUT ? `${output.slice(0, MAX_OUTPUT)}\n\n[Salida truncada]` : output;
      for (let i = 0; i < cut.length; i += CHUNK) {
        await melody.reply(`ᗜᗜ ׂ₎💻ິㅤ࣭ㅤׄㅤ ${title}\n\n${cut.slice(i, i + CHUNK)}`);
      }
    };

    if (!text) {
      return melody.reply("ᗜᗜ ׂ₎💻ິㅤ࣭ㅤׄㅤ `𝗜ngresa` el código que deseas ejecutar.");
    }

    const printed: string[] = [];
    const print = (...values: unknown[]) => {
      if (printed.length < 15) printed.push(formatWithOptions(INSPECT, ...values));
    };

    try {
      const body = commandName === "e" ? `return (${text}\n);` : text;
      const run = new AsyncFunction("melody", "client", "sock", "msg", "chat", "args", "db", "require", "print", body);
      const result = await run(melody, client, client, msg, chat, args, db, require, print);
      if (result !== undefined || !printed.length) {
        printed.push(formatWithOptions(INSPECT, result));
      }
      await send("`𝗝avaScript`", printed.join("\n"));
    } catch (error) {
      await send("`𝗘rror`", formatWithOptions(INSPECT, error));
    }
  }
};
