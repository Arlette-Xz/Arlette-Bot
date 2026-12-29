import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "#db";

export interface GachaCharacter {
  id?: string;
  characterId?: string;
  name: string;
  gender: string;
  series: string;
  value: number;
  imageTag?: string;
}

const catalogPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/gacha-characters.json");
export const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as GachaCharacter[];
const byName = new Map(catalog.map((character) => [character.name.toLocaleLowerCase(), character]));
let catalogSeeded = false;

export function ensureGachaCatalog(): void {
  if (catalogSeeded) return;
  db.seedGachaCatalog(catalog);
  catalogSeeded = true;
}


export function findCharacter(query: string): GachaCharacter | undefined {
  const clean = query.trim().toLocaleLowerCase();
  if (!clean) return undefined;
  return byName.get(clean) || db.findGachaCharacter(clean) || catalog.find((character) => character.name.toLocaleLowerCase().includes(clean));
}

export function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const left = seconds % 60;
  return minutes ? `${minutes} min ${left} s` : `${left} s`;
}

export function displayName(userId: string, pushName?: string): string {
  return pushName || db.getUser(userId).pushName || userId.split("@")[0];
}

export function quotedMessageId(msg: any): string | undefined {
  const content = msg?.message;
  const candidates = [
    content?.extendedTextMessage?.contextInfo,
    content?.imageMessage?.contextInfo,
    content?.videoMessage?.contextInfo,
    content?.documentMessage?.contextInfo,
    content?.stickerMessage?.contextInfo,
    content?.buttonsResponseMessage?.contextInfo,
    content?.listResponseMessage?.contextInfo,
    content?.templateButtonReplyMessage?.contextInfo
  ];
  return candidates.map((item) => item?.stanzaId).find((id) => typeof id === "string");
}
