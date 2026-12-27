import type { WASocket, proto, GroupMetadata } from "baileys";
import type { UserData, GroupData } from "#db";

export interface Context {
  client: WASocket;
  msg: proto.IWebMessageInfo;
  chat: string;
  sender: string;
  senderJid: string;
  commandName: string;
  args: string[];
  text: string;
  prefix: string;
  isOwner: boolean;
  isAdmin: boolean;
  isBotAdmin: boolean;
  groupMetadata: GroupMetadata;
  user: UserData;
  group: GroupData;
  reply: (text: string) => Promise<void>;
  replyBanner: (caption: string, url: string) => Promise<void>;
  settings: typeof import("#settings").settings;
}

export interface Command {
  command: string[];
  description?: string;
  example?: string;
  owner?: boolean;
  admin?: boolean;
  botadm?: boolean;
  execute: (ctx: Context) => Promise<void> | void;
}
