import { settings } from "#settings";
import { UserJid, isLidUser, normalizeNumber, unwrapMessage } from "#helper";
import { db } from "#db";
import type { Context } from "#context";

const GENDER_WORDS: Array<[RegExp, string, string]> = [
  [/\bcansade\b/gi, "cansado", "cansada"],
  [/\baburride\b/gi, "aburrido", "aburrida"],
  [/\bquiete\b/gi, "quieto", "quieta"],
  [/\broje\b/gi, "rojo", "roja"],
  [/\bmisme\b/gi, "mismo", "misma"],
  [/\bnerviose\b/gi, "nervioso", "nerviosa"],
  [/\bdormide\b/gi, "dormido", "dormida"],
  [/\bvillane\b/gi, "villano", "villana"],
  [/\bsegure\b/gi, "seguro", "segura"],
  [/\bamigue\b/gi, "amigo", "amiga"],
  [/\bmareade\b/gi, "mareado", "mareada"],
  [/\bcongelade\b/gi, "congelado", "congelada"],
  [/\bconvencide\b/gi, "convencido", "convencida"]
];

function applyGender(text: string, gender?: string): string {
  const g = String(gender || "").trim().toLowerCase();
  if (g !== "hombre" && g !== "mujer") return text;
  const idx = g === "hombre" ? 1 : 2;
  let result = text;
  for (const [pattern, masc, fem] of GENDER_WORDS) {
    result = result.replace(pattern, idx === 1 ? masc : fem);
  }
  return result;
}

const NSFW_PHRASES = {
  scenes: {
    spank: ["le da una nalgada sonora a", "le propina una nalgada juguetona a"],
    undress: ["le quita la ropa a", "desviste a"],
    yuri: ["hace tijeras con", "protagoniza una escena de tijeras con"],
    sixnine: ["hace un 69 con", "se acomoda para un 69 con"],
    anal: ["le da por el culo a", "penetra analmente a"],
    fuck: ["se coge a", "le da duro a"],
    cummouth: ["le acaba en la boca a", "le llena la boca de corrida a"],
    suckboobs: ["le chupa las tetas a", "se deleita chupando las tetas de"],
    cumshot: ["le echa la corrida a", "acaba sobre"],
    lickpussy: ["le lame el coño a", "se pone a lamer el coño de"],
    lickdick: ["le lame la polla a", "se deleita lamiendo la polla de"],
    lickass: ["le lame el culo a", "se pone a lamer el culo de"],
    handjob: ["le hace una paja manual a", "le masturba la polla a"],
    grope: ["le agarra las nalgas a", "le soba las nalgas a"],
    cum: ["viola a", "se corre dentro de"],
    fingering: ["le dedea el coño a", "le mete los dedos a"],
    creampie: ["le hace un creampie a", "acaba dentro de"],
    facesitting: ["se sienta en la cara de", "le aplasta la cara con el coño a"],
    futanari: ["le muestra su futanari a", "se transforma en futanari para"],
    pegging: ["le hace pegging a", "lo penetra con arnés a"],
    bondage: ["ata a", "lo amarra con cuerdas a"],
    deepthroat: ["le hace garganta profunda a", "se la mete hasta la garganta a"],
    thighjob: ["le hace sexo entre muslos a", "le da una rusa con los muslos a"],
    yaoi: ["protagoniza una escena yaoi con", "hace yaoi con"],
    bukkake: ["le hace un bukkake a", "acaba múltiples veces sobre"],
    orgy: ["organiza una orgía con", "se une a una orgía con"],
    grabboobs: ["le agarra las tetas a", "le aprieta las tetas a"],
    blowjob: ["le mama la polla a", "le hace una mamada a"],
    boobjob: ["le hace una rusa a", "le da una rusa a"],
    fap: ["se hace una paja pensando en", "se masturba mirando a"],
    footjob: ["le hace una paja con los pies a", "le estimula la polla con los pies a"],
    squirting: ["hace que se corra a chorros a", "le provoca squirting a"]
  },
  soloEndings: [
    ".",
    ", con todo el dramatismo de su anime favorito.",
    ", como si tuviera música de fondo.",
    ", sin notar que todo el chat está mirando.",
    ", mientras espera el siguiente episodio.",
    ", y después intenta disimularlo.",
    ", con una expresión que lo dice todo.",
    ", intentando mantener la compostura.",
    ", como si acabara de vivir el momento más intenso del día.",
    ", dándole un toque de drama que nadie pidió.",
    ", y el silencio del grupo lo dice todo.",
    ", convencide de que salió mejor en su cabeza."
  ],
  targetEndings: [
    ", mientras {target} presencia la escena.",
    ", y le dedica la actuación a {target}.",
    ", con {target} como testigo de primera fila.",
    ", invitando a {target} a unirse a la escena.",
    ", para sorpresa de {target}.",
    ", mientras {target} intenta seguirle el ritmo.",
    ", esperando que {target} no se lo tome demasiado en serio.",
    ", con {target} observando desde primera fila.",
    ", como si {target} fuera parte del elenco principal.",
    ", para que {target} recuerde esta escena por mucho tiempo.",
    ", mientras {target} decide si aplaudir o salir corriendo.",
    ", y {target} queda con más preguntas que respuestas."
  ]
} as const;

interface NsfwInteractionResponse {
  status?: boolean;
  result?: {
    reaction?: string;
    hash?: string;
    url?: string;
  };
}

async function fetchNsfwReaction(type: string): Promise<{ description: string; video: Buffer }> {
  const endpoint = new URL(
    "/anime/nsfw-interaction",
    settings.apis?.stephany?.url || "https://api.stephany.shop"
  );
  endpoint.searchParams.set("type", type);

  const apiController = new AbortController();
  const apiTimer = setTimeout(() => apiController.abort(), 20_000);
  let data: NsfwInteractionResponse;
  try {
    const response = await fetch(endpoint, { signal: apiController.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = (await response.json()) as NsfwInteractionResponse;
  } finally {
    clearTimeout(apiTimer);
  }

  if (!data.status || !data.result?.url) {
    throw new Error("La API no devolvió una reacción NSFW válida");
  }

  let mediaUrl: URL;
  try {
    mediaUrl = new URL(data.result.url);
  } catch {
    throw new Error("La API devolvió una URL de video inválida");
  }
  if (mediaUrl.protocol !== "https:") {
    throw new Error("La API devolvió una URL de video inválida");
  }

  const mediaController = new AbortController();
  const mediaTimer = setTimeout(() => mediaController.abort(), 45_000);
  try {
    const response = await fetch(mediaUrl, { signal: mediaController.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > 32 * 1024 * 1024) throw new Error("El video supera el tamaño permitido");

    const video = Buffer.from(await response.arrayBuffer());
    if (!video.length || video.length > 32 * 1024 * 1024) {
      throw new Error("El video está vacío o supera el tamaño permitido");
    }
    return {
      description: data.result.reaction || type,
      video
    };
  } finally {
    clearTimeout(mediaTimer);
  }
}

export async function sendNsfwReaction(ctx: Context, type: string): Promise<void> {
  try {
    if (!ctx.chat.endsWith("@g.us")) {
      await ctx.reply("Este comando solo funciona en grupos.");
      return;
    }

    const group = db.getGroup(ctx.chat);
    if (!group.nsfw) {
      await ctx.reply("🔞 El modo NSFW está *desactivado* en este grupo. Un administrador debe activarlo con *.nsfw on*.");
      return;
    }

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
    let targetMentionJid: string | null = null;
    let targetLabel: string | null = null;
    if (targetCandidate) {
      const resolved = await UserJid(ctx.client, ctx.chat, targetCandidate);
      const candidateIsLid = isLidUser(targetCandidate);
      const resolvedPnIsKnown =
        Boolean(resolved.pn) &&
        (!candidateIsLid ||
          normalizeNumber(resolved.pn) !== normalizeNumber(targetCandidate));
      targetJid = resolved.lid || (candidateIsLid ? targetCandidate : resolved.pn || targetCandidate);

      const isSender =
        (resolvedPnIsKnown &&
          normalizeNumber(resolved.pn) === normalizeNumber(ctx.senderJid)) ||
        (Boolean(resolved.lid) && resolved.lid === ctx.user.lid) ||
        targetCandidate === ctx.senderJid ||
        targetCandidate === ctx.user.lid;
      if (isSender) {
        targetJid = null;
        targetMentionJid = null;
      } else {
        targetMentionJid = targetJid;
      }

      if (targetJid) {
        let storedName: string | null = null;
        const userIds = new Set([resolved.pn, resolved.lid, targetCandidate]);
        for (const userId of userIds) {
          if (!userId || !db.hasUser(userId)) continue;
          const name = db.getUser(userId).pushName.trim().replace(/^@+/, "");
          if (name && name !== "Usuario") {
            storedName = name;
            break;
          }
        }

        let username: string | null = null;
        if (!storedName && typeof ctx.client.fetchUsernames === "function") {
          try {
            const usernameJid = resolved.lid || targetJid;
            const usernames = await ctx.client.fetchUsernames(usernameJid);
            username = usernames.find((entry) => entry.username)?.username || null;
          } catch (error) {
            console.warn("No se pudo consultar el username de la mención:", error);
          }
        }

        const phoneNumber = resolvedPnIsKnown
          ? normalizeNumber(resolved.pn)
          : candidateIsLid
            ? ""
            : normalizeNumber(targetCandidate);
        if (!storedName && !username && phoneNumber) {
          targetMentionJid = resolvedPnIsKnown ? resolved.pn : targetCandidate;
        }
        targetLabel = storedName
          ? `\`${storedName}\``
          : username
            ? `\`${username.replace(/^@+/, "")}\``
            : phoneNumber
              ? `@${phoneNumber}`
              : "alguien";
      }
    }

    const { description, video } = await fetchNsfwReaction(type);
    const senderName = ctx.user.pushName || ctx.msg.pushName || "Usuario";
    const senderGender = db.getUser(ctx.senderJid)?.gender || ctx.user?.gender || "";
    const scenePhrases =
      NSFW_PHRASES.scenes[type] || [`se dispone a ${description.toLowerCase()} con`];
    const phrase = `\`${senderName}\` ${
      scenePhrases[Math.floor(Math.random() * scenePhrases.length)]
    }${
      targetJid
        ? ANIME_TARGET_ENDINGS[
            Math.floor(Math.random() * ANIME_TARGET_ENDINGS.length)
          ].replaceAll("{target}", targetLabel || "")
        : NSFW_PHRASES.soloEndings[
            Math.floor(Math.random() * NSFW_PHRASES.soloEndings.length)
          ]
    }`;
    const rawCaption = phrase;
    const caption = applyGender(rawCaption, senderGender);
    const captionWithFooter = `${caption}\n\n> Powered By *${settings.name}*`;
    const mentions = targetJid && targetLabel?.startsWith("@")
      ? [targetMentionJid || targetJid, ctx.senderJid]
      : [ctx.senderJid];

    await ctx.client.sendMessage(
      ctx.chat,
      { video, gifPlayback: true, caption: captionWithFooter, mentions },
      { quoted: ctx.msg as any }
    );
  } catch (error) {
    console.error(`Error en reacción NSFW '${type}':`, error);
    await ctx.reply("◈ No pude obtener esa reacción NSFW. Inténtalo de nuevo más tarde.");
  }
}

const ANIME_TARGET_ENDINGS = [
  ", mientras {target} presencia la escena.",
  ", y le dedica la actuación a {target}.",
  ", con {target} como testigo de primera fila.",
  ", invitando a {target} a unirse a la escena.",
  ", para sorpresa de {target}.",
  ", mientras {target} intenta seguirle el ritmo.",
  ", esperando que {target} no se lo tome demasiado en serio.",
  ", con {target} observando desde primera fila.",
  ", como si {target} fuera parte del elenco principal.",
  ", para que {target} recuerde esta escena por mucho tiempo.",
  ", mientras {target} decide si aplaudir o salir corriendo.",
  ", y {target} queda con más preguntas que respuestas."
];
