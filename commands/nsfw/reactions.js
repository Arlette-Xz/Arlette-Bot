import fs from "node:fs/promises";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { db } from "#db";

const SHARES_PATH = "./shares.json";

const captions: Record<string, (from: string, to: string) => string> = {
  anal: (from, to) => from === to ? 'se la metió en el ano.' : 'se la metió en el ano a',
  cum: (from, to) => from === to ? 'se vino dentro de... Omitiremos eso.' : 'se vino dentro de',
  undress: (from, to) => from === to ? 'se está quitando la ropa' : 'le está quitando la ropa a',
  fuck: (from, to) => from === to ? 'se entrega al deseo' : 'se está cogiendo a',
  spank: (from, to) => from === to ? 'está dando una nalgada' : 'le está dando una nalgada a',
  lickpussy: (from, to) => from === to ? 'está lamiendo un coño' : 'le está lamiendo el coño a',
  fap: (from, to) => from === to ? 'se está masturbando' : 'se está masturbando pensando en',
  grope: (from, to) => from === to ? 'se lo está manoseando' : 'se lo está manoseando a',
  sixnine: (from, to) => from === to ? 'está haciendo un 69' : 'está haciendo un 69 con',
  suckboobs: (from, to) => from === to ? 'está chupando unas ricas tetas' : 'le está chupando las tetas a',
  grabboobs: (from, to) => from === to ? 'está agarrando unas tetas' : 'le está agarrando las tetas a',
  blowjob: (from, to) => from === to ? 'está dando una rica mamada' : 'le dio una mamada a',
  boobjob: (from, to) => from === to ? 'esta haciendo una rusa' : 'le está haciendo una rusa a',
  footjob: (from, to) => from === to ? 'está haciendo una paja con los pies' : 'le está haciendo una paja con los pies a',
  yuri: (from, to) => from === to ? 'está haciendo tijeras!' : 'hizo tijeras con',
  cummouth: (from, to) => from === to ? 'está llenando la boca de alguien con cariño' : 'está llenando la boca de',
  cumshot: (from, to) => from === to ? 'se la metió a alguien y ahora viene el regalo' : 'le dio un regalo sorpresa a',
  handjob: (from, to) => from === to ? 'le da una paja a alguien con cariño' : 'le está haciendo una paja a',
  lickass: (from, to) => from === to ? 'saborea un culo sin detenerse' : 'le está lamiendo el culo a',
  lickdick: (from, to) => from === to ? 'chupa con ganas un pene' : 'se la mete todo en la boca para',
  fingering: (from, to) => from === to ? 'se está metiendo los dedos' : 'le está metiendo los dedos a',
  creampie: (from, to) => from === to ? 'terminó dentro sin avisar...' : 'terminó dentro de',
  facesitting: (from, to) => from === to ? 'está sentándose en una cara' : 'se sentó en la cara de',
  deepthroat: (from, to) => from === to ? 'se la traga hasta el fondo' : 'le está haciendo una garganta profunda a',
  thighjob: (from, to) => from === to ? 'está frotando entre los muslos' : 'le está haciendo una entre piernas a',
  bondage: (from, to) => from === to ? 'está atado y sin escapatoria...' : 'ató bien amarrado a',
  pegging: (from, to) => from === to ? 'está recibiendo lo que no esperaba' : 'le está dando por detrás a',
  futanari: (from, to) => from === to ? 'tiene lo mejor de los dos mundos' : 'le demostró lo que tiene a',
  yaoi: (from, to) => from === to ? 'está disfrutando de un momento muy intenso' : 'se lo pasó genial con',
  bukkake: (from, to) => from === to ? 'terminó solo... de una forma muy especial' : 'invitó a sus amigos a acabar encima de',
  orgy: (from, to) => from === to ? 'está en una orgía' : 'organizó una orgía con',
  squirting: (from, to) => from === to ? 'llegó al límite y se vino con todo' : 'la llevó al límite hasta que se vino con todo'
};

const symbols = ['(⁠◠⁠‿⁠◕⁠)', '˃͈◡˂͈', '૮(˶ᵔᵕᵔ˶)ა', '(づ｡◕‿‿◕｡)づ', '(✿◡‿◡)', '(꒪⌓꒪)', '(✿✪‿✪｡)', '(*≧ω≦)', '(✧ω◕)', '˃ 𖥦 ˂', '(⌒‿⌒)', '(¬‿¬)', '(✧ω✧)',  '✿(◕ ‿◕)✿',  'ʕ•́ᴥ•̀ʔっ', '(ㅇㅅㅇ❀)',  '(∩︵∩)',  '(✪ω✪)',  '(✯◕‿◕✯)', '(•̀ᴗ•́)و ̑̑'];

function getRandomSymbol(): string {
  return symbols[Math.floor(Math.random() * symbols.length)];
}

const alias: Record<string, string[]> = {
  anal: ['anal','violar'],
  cum: ['cum'],
  undress: ['undress','encuerar'],
  fuck: ['fuck','coger'],
  spank: ['spank','nalgada'],
  lickpussy: ['lickpussy'],
  fap: ['fap','paja'],
  grope: ['grope'],
  sixnine: ['sixnine','69'],
  suckboobs: ['suckboobs'],
  grabboobs: ['grabboobs'],
  blowjob: ['blowjob','mamada','bj'],
  boobjob: ['boobjob'],
  yuri: ['yuri','tijeras'],
  footjob: ['footjob'],
  cummouth: ['cummouth'],
  cumshot: ['cumshot'],
  handjob: ['handjob'],
  lickass: ['lickass'],
  lickdick: ['lickdick'],
  fingering: ['fingering'],
  creampie: ['creampie'],
  facesitting: ['facesitting'],
  deepthroat: ['deepthroat'],
  thighjob: ['thighjob'],
  bondage: ['bondage'],
  pegging: ['pegging'],
  futanari: ['futanari', 'futa'],
  yaoi: ['yaoi'],
  bukkake: ['bukkake'],
  orgy: ['orgy', 'orgia'],
  squirting: ['squirt', 'squirting']
};

export default {
  command: ['anal','violar','cum','undress','encuerar','fuck','coger','spank','nalgada','lickpussy','fap','paja','grope','sixnine','69','suckboobs','grabboobs','blowjob','mamada','bj','boobjob','yuri','tijeras','footjob','cummouth','cumshot','handjob','lickass','lickdick','fingering','creampie','facesitting','deepthroat','thighjob','bondage','pegging','futanari','futa','yaoi','bukkake','orgy','orgia','squirt','squirting'],
  category: 'nsfw',
  description: 'Comandos de reacciones NSFW entre usuarios.',
  example: 'spank @usuario',
  async execute(ctx: any) {
    const { client: sock, chat, msg, prefix: usedPrefix, command } = ctx;

    const chatData = db.getChat(chat);
    if (!chatData.nsfw) {
      return ctx.reply(
        `ꕥ El contenido *NSFW* está desactivado en este grupo.\n\n` +
        `Un *administrador* puede activarlo con el comando:\n` +
        `» *${usedPrefix}nsfw on*`
      );
    }

    const currentCommand = Object.keys(alias).find(key => alias[key].includes(command)) || command;
    if (!captions[currentCommand]) return;

    const senderCandidate =
      ctx.senderJid || ctx.sender || msg?.key?.participant || msg?.key?.remoteJid || "";
    const senderResolved = await UserJid(sock, chat, senderCandidate);
    const senderIsLid = isLidUser(senderCandidate);
    const senderPnIsKnown =
      Boolean(senderResolved.pn) &&
      (!senderIsLid || normalizeNumber(senderResolved.pn) !== normalizeNumber(senderCandidate));
    const senderKey = senderPnIsKnown ? senderResolved.pn : senderResolved.lid || senderCandidate;

    const raw = unwrapMessage(msg?.message);
    const contextInfo = raw?.extendedTextMessage?.contextInfo;
    const mentionedJid = contextInfo?.mentionedJid || msg?.mentionedJid || [];
    const quotedSender = contextInfo?.participant || msg?.quoted?.sender;
    const who = mentionedJid[0] || quotedSender || senderCandidate;

    const whoResolved = await UserJid(sock, chat, who);
    const whoIsLid = isLidUser(who);
    const whoPnIsKnown =
      Boolean(whoResolved.pn) &&
      (!whoIsLid || normalizeNumber(whoResolved.pn) !== normalizeNumber(who));
    const whoKey = whoPnIsKnown ? whoResolved.pn : whoResolved.lid || who;

    const from = db.getUser(senderKey);
    const fromName = from?.name || '@' + senderCandidate.split('@')[0];
    const to = db.getUser(whoKey);
    const toName = to?.name || '@' + who.split('@')[0];

    const captionText = captions[currentCommand](fromName, toName);
    const caption =
      who !== senderCandidate
        ? `\`${fromName}\` ${captionText} \`${toName}.\` ${getRandomSymbol()}.`
        : `\`${fromName}\` ${captionText} ${getRandomSymbol()}.`;

    try {
      const sharesData = JSON.parse(await fs.readFile(SHARES_PATH, 'utf8'));
      const videos = sharesData.nsfw[currentCommand];
      const randomVideo = videos[Math.floor(Math.random() * videos.length)];
      await sock.sendMessage(
        chat,
        { video: { url: randomVideo }, gifPlayback: true, caption, mentions: [who, senderCandidate] },
        { quoted: msg }
      );
    } catch (e: any) {
      await ctx.reply(`> An unexpected error occurred while executing command *${usedPrefix + command}*. Please try again or contact support if the issue persists.\n> [Error: *${e.message}*]`);
    }
  }
};
