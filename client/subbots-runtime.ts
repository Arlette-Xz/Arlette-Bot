import type { WASocket, proto } from "baileys";
import { startClient } from "#client";
import { hasSQLiteAuthSession } from "#auth";
import { handle } from "#handler";
import {
  getRegisteredBot,
  getSubbotAuthPath,
  listRegisteredBots,
  registerBot,
  setBotStatus,
  type BotStatus
} from "#subbots";

const sockets = new Map<string, Set<WASocket>>();
const starts = new Map<string, Promise<void>>();

function trackSocket(number: string, socket: WASocket, online: boolean): void {
  let active = sockets.get(number);
  if (!active) {
    active = new Set();
    sockets.set(number, active);
  }
  if (online) active.add(socket);
  else {
    active.delete(socket);
    if (!active.size) sockets.delete(number);
  }
}

export async function startSubbot(
  number: string,
  deliverPairingCode: (code: string) => Promise<void>,
  reportError: (error: unknown) => Promise<void>
): Promise<"started" | "already-running"> {
  const existing = getRegisteredBot(number);
  if (existing?.type === "principal") throw new Error("Ese número ya es el bot principal.");
  if (existing?.status === "online" || existing?.status === "connecting" || starts.has(number)) {
    return "already-running";
  }

  registerBot(number, "subbot", "pairing");
  const task = (async () => {
    try {
      const socket = await startClient(
        (client, msg: proto.IWebMessageInfo) => {
          void handle(client, msg);
        },
        {
          phoneNumber: number,
          authDbPath: getSubbotAuthPath(number),
          onPairingCode: async (code) => {
            await deliverPairingCode(code);
          },
          onStatus: async (status, connectedNumber, socket) => {
            const mappedStatus: BotStatus = status;
            setBotStatus(connectedNumber, mappedStatus);
            trackSocket(connectedNumber, socket, status === "online" || status === "connecting");
            if (status === "logged_out") {
              await reportError(new Error("La sesión del subbot fue cerrada desde WhatsApp."));
            }
          }
        }
      );
      trackSocket(number, socket, true);
    } catch (error) {
      setBotStatus(number, "offline");
      await reportError(error);
      throw error;
    }
  })();
  starts.set(number, task);
  try {
    await task;
    return "started";
  } finally {
    starts.delete(number);
  }
}

export async function recoverSubbots(): Promise<void> {
  const bots = listRegisteredBots().filter(
    (bot) => bot.type === "subbot" && bot.status !== "logged_out" && bot.status !== "pairing"
  );

  await Promise.all(
    bots.map(async (bot) => {
      try {
        const authPath = getSubbotAuthPath(bot.number);
        if (!(await hasSQLiteAuthSession(authPath))) {
          setBotStatus(bot.number, "offline");
          return;
        }
        setBotStatus(bot.number, "offline");
        await startSubbot(
          bot.number,
          async () => {},
          async (error) => {
            console.error(`No se pudo reconectar el subbot ${bot.number}:`, error);
          }
        );
      } catch (error) {
        setBotStatus(bot.number, "offline");
        console.error(`No se pudo recuperar el subbot ${bot.number}:`, error);
      }
    })
  );
}

export function closeSubbots(): void {
  for (const socketsForBot of sockets.values()) {
    for (const socket of socketsForBot) socket.end(undefined);
  }
  sockets.clear();
}
