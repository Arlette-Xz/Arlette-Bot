import { settings } from "#settings";
import { UserJid, normalizeNumber, unwrapMessage } from "#helper";
import type { Context } from "#context";

const PHRASES = {
  solo: [
    "{sender} aparece con una reacción de {action} y mucho estilo.",
    "{sender} comparte su reacción de {action} con todo el grupo.",
    "¡Atención! {sender} acaba de hacer una reacción de {action}.",
    "{sender} deja que su ánimo hable con una reacción de {action}.",
    "Una reacción de {action} alegra el momento de {sender}.",
    "{sender} se suma a la conversación con una reacción de {action}.",
    "¡Momento anime! {sender} hace una reacción de {action}.",
    "{sender} le pone emoción al chat con su reacción de {action}.",
    "Con mucho sentimiento, {sender} hace una reacción de {action}.",
    "{sender} sorprende al grupo con una reacción de {action}.",
    "Una pequeña reacción de {action} para expresar lo que siente {sender}.",
    "{sender} llega con energía renovada y una reacción de {action}.",
    "El chat recibe una reacción de {action} cortesía de {sender}.",
    "{sender} convierte este instante en una escena anime de {action}.",
    "¡Qué momento! {sender} acaba de compartir una reacción de {action}.",
    "{sender} se expresa a su manera con una reacción de {action}.",
    "La reacción de {action} de {sender} entra en escena.",
    "{sender} le da un toque especial al chat con una reacción de {action}.",
    "Desde el mundo anime, {sender} trae una reacción de {action}.",
    "{sender} manda una reacción de {action} para cambiar el ambiente.",
    "Una reacción de {action} aparece en el chat gracias a {sender}.",
    "{sender} protagoniza una escena de {action} digna de anime.",
    "El día mejora con la reacción de {action} de {sender}.",
    "{sender} hace su entrada triunfal con una reacción de {action}.",
    "¡Una reacción de {action} para compartir el buen momento de {sender}!",
    "{sender} elige una reacción de {action} para decirlo todo sin palabras.",
    "Con una reacción de {action}, {sender} se roba la escena.",
    "{sender} pone una pizca de anime en el grupo con su reacción de {action}.",
    "La reacción de {action} de {sender} ya está aquí.",
    "{sender} comparte un instante de anime con una reacción de {action}."
  ],
  target: [
    "{sender} le dedica a {target} una reacción de {action}.",
    "¡Una reacción de {action} para {target}, cortesía de {sender}!",
    "{sender} sorprende a {target} con una reacción de {action}.",
    "{sender} comparte con {target} su reacción de {action}.",
    "Con mucho sentimiento, {sender} le manda a {target} una reacción de {action}.",
    "{sender} y {target} protagonizan una escena anime de {action}.",
    "¡Momento anime! {sender} hace una reacción de {action} para {target}.",
    "{sender} alegra el momento de {target} con una reacción de {action}.",
    "Una reacción de {action} aparece entre {sender} y {target}.",
    "{sender} elige una reacción de {action} para compartirla con {target}.",
    "{target} recibe una reacción de {action} de parte de {sender}.",
    "{sender} le pone emoción al chat con una reacción de {action} para {target}.",
    "¡Qué escena! {sender} comparte una reacción de {action} con {target}.",
    "{sender} le dedica a {target} un instante de anime: una reacción de {action}.",
    "La reacción de {action} de {sender} va directo para {target}.",
    "{sender} y {target} comparten un divertido momento de {action}.",
    "{sender} cambia el ambiente con una reacción de {action} para {target}.",
    "Una reacción de {action} une a {sender} y {target} en esta escena.",
    "{sender} aparece con una reacción de {action} especialmente para {target}.",
    "¡Escena desbloqueada! {sender} sorprende a {target} con {action}.",
    "{sender} convierte el chat en anime con una reacción de {action} para {target}.",
    "{target} es el protagonista de la reacción de {action} que comparte {sender}.",
    "{sender} le regala a {target} una reacción de {action}.",
    "Un toque de anime para {target}: {sender} comparte una reacción de {action}.",
    "{sender} hace su entrada y dedica una reacción de {action} a {target}.",
    "¡El momento perfecto! {sender} hace una reacción de {action} junto a {target}.",
    "{sender} expresa su ánimo con una reacción de {action} para {target}.",
    "La escena de {action} entre {sender} y {target} ya comenzó.",
    "{sender} y {target} se llevan todas las miradas con esta reacción de {action}.",
    "Una reacción de {action} para hacer sonreír a {target}, de parte de {sender}."
  ]
} as const;

interface InteractionResponse {
  status?: boolean;
  result?: {
    reaction?: string;
    description?: string;
    url?: string;
  };
}

async function getInteraction(type: string): Promise<{ description: string; video: Buffer }> {
  const endpoint = new URL("/anime/interaction", settings.apis?.stephany?.url || "https://api.stephany.shop");
  endpoint.searchParams.set("type", type);

  const apiController = new AbortController();
  const apiTimer = setTimeout(() => apiController.abort(), 20_000);
  let data: InteractionResponse;
  try {
    const response = await fetch(endpoint, { signal: apiController.signal });
    if (!response.ok) throw new Error(`La API respondió HTTP ${response.status}`);
    data = (await response.json()) as InteractionResponse;
  } finally {
    clearTimeout(apiTimer);
  }

  if (!data.status || !data.result?.description || !data.result.url) {
    throw new Error("La API no devolvió una reacción válida");
  }

  const mediaUrl = new URL(data.result.url);
  if (mediaUrl.protocol !== "https:") throw new Error("La API devolvió una URL de video inválida");

  const mediaController = new AbortController();
  const mediaTimer = setTimeout(() => mediaController.abort(), 45_000);
  try {
    const response = await fetch(mediaUrl, { signal: mediaController.signal });
    if (!response.ok) throw new Error(`No se pudo descargar el video (HTTP ${response.status})`);

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > 32 * 1024 * 1024) throw new Error("El video supera el tamaño permitido");

    const video = Buffer.from(await response.arrayBuffer());
    if (!video.length || video.length > 32 * 1024 * 1024) throw new Error("El video está vacío o supera el tamaño permitido");
    return { description: data.result.description, video };
  } finally {
    clearTimeout(mediaTimer);
  }
}

export default {
  command: [
    "peek", "comfort", "thinkhard", "curious", "sniff", "stare", "trip", "blowkiss", "snuggle", "angry",
    "bleh", "bored", "clap", "coffee", "dramatic", "drunk", "cold", "kisscheek", "sing", "tickle",
    "scream", "push", "nope", "jump", "heat", "gaming", "draw", "call", "laugh", "love", "pout",
    "punch", "run", "sad", "scared", "shy", "sleep", "smoke", "spit", "step", "think", "walk",
    "hug", "eat", "kiss", "wink", "pat", "happy", "bully", "bite", "blush", "wave", "bath", "smug",
    "smile", "highfive", "handhold", "cringe", "bonk", "cry", "lick", "slap", "dance", "cuddle", "yawn",
    "talk", "study", "sneeze", "sick", "scrub", "poke", "kisshead", "kicked", "facepalm", "cook", "boop",
    "fistbump", "piggyback", "sharefood", "protect", "scold", "tease", "jealous", "celebrate", "salute",
    "bow", "spin", "pose", "flex", "apologize", "pillowfight", "tiptoe", "picnic"
  ],
  description: "Envía una reacción anime con video",
  example: "hug @usuario",
  async execute(ctx: Context) {
    try {
      const raw = unwrapMessage(ctx.msg.message);
      const contextInfo = (raw?.extendedTextMessage as any)?.contextInfo;
      const mentionedJid = contextInfo?.mentionedJid?.[0];
      const quotedSender = contextInfo?.participant;
      const argument = ctx.args[0];

      let targetCandidate = mentionedJid || quotedSender || null;
      if (!targetCandidate && argument && !argument.startsWith("@")) {
        const number = normalizeNumber(argument);
        if (number) targetCandidate = `${number}@s.whatsapp.net`;
      }

      let targetJid: string | null = null;
      let targetLabel: string | null = null;
      if (targetCandidate) {
        const resolved = await UserJid(ctx.client, ctx.chat, targetCandidate);
        targetJid = resolved.pn || targetCandidate;
        if (normalizeNumber(targetJid) === normalizeNumber(ctx.senderJid)) targetJid = null;
        if (targetJid) {
          targetLabel = `@${normalizeNumber(targetJid) || targetJid.split("@")[0]}`;
        }
      }

      const { description, video } = await getInteraction(ctx.commandName);
      const phrases = targetJid ? PHRASES.target : PHRASES.solo;
      const phrase = phrases[Math.floor(Math.random() * phrases.length)];
      const caption = phrase
        .replaceAll("{sender}", ctx.user.pushName || "Usuario")
        .replaceAll("{action}", description.toLowerCase())
        .replaceAll("{target}", targetLabel || "");
      const mentions = targetJid ? [targetJid, ctx.senderJid] : [ctx.senderJid];

      await ctx.client.sendMessage(
        ctx.chat,
        { video, gifPlayback: true, caption, mentions },
        { quoted: ctx.msg }
      );
    } catch (error) {
      console.error(`Error en reacción anime '${ctx.commandName}':`, error);
      await ctx.reply("◈ No pude obtener esa reacción anime. Inténtalo de nuevo más tarde.");
    }
  }
};
