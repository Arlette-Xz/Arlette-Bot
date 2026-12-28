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
    spank: {
      solo: [
        "se da una nalgada a sí mismo(a) con fuerza",
        "se propina una nalgada juguetona en la ducha",
        "practica nalgadas frente al espejo"
      ],
      target: [
        "le da una nalgada sonora a",
        "le propina una nalgada juguetona a",
        "le suelta una palmada en las nalgas a"
      ]
    },
    undress: {
      solo: [
        "se desnuda lentamente frente a la cámara",
        "se quita la ropa pieza por pieza",
        "juega a quitarse la ropa con estilo"
      ],
      target: [
        "le quita la ropa a",
        "desviste a",
        "le arranca la ropa a"
      ]
    },
    yuri: {
      solo: [
        "se graba un video de tijeras en solitario",
        "practica tijeras consigo mismo(a) frente al espejo",
        "simula una escena de tijeras en solitario"
      ],
      target: [
        "hace tijeras con",
        "protagoniza una escena de tijeras con",
        "se enreda en un 69 lésbico con"
      ]
    },
    sixnine: {
      solo: [
        "se acomoda en un 69 imaginario con su almohada",
        "practica la postura del 69 en solitario",
        "se graba un 69 con su propia mano"
      ],
      target: [
        "hace un 69 con",
        "se acomoda para un 69 con",
        "comparte un 69 con"
      ]
    },
    anal: {
      solo: [
        "se introduce un juguete por el culo",
        "se da placer anal en solitario",
        "explora su lado anal con un dildo"
      ],
      target: [
        "le da por el culo a",
        "penetra analmente a",
        "le rompe el culo a"
      ]
    },
    fuck: {
      solo: [
        "se coge a sí mismo(a) con un juguete",
        "se da placer intenso en solitario",
        "se la mete hasta el fondo con un dildo"
      ],
      target: [
        "se coge a",
        "le da duro a",
        "se la mete a"
      ]
    },
    cummouth: {
      solo: [
        "se acaba en la boca a sí mismo(a)",
        "se llena la boca de su propia corrida",
        "saborea su propia corrida"
      ],
      target: [
        "le acaba en la boca a",
        "le llena la boca de corrida a",
        "le dispara la corrida en la boca a"
      ]
    },
    suckboobs: {
      solo: [
        "se chupa las tetas a sí mismo(a)",
        "se lame los pezones con lujuria",
        "se aprieta y chupa sus propias tetas"
      ],
      target: [
        "le chupa las tetas a",
        "se deleita chupando las tetas de",
        "le lame los pezones a"
      ]
    },
    cumshot: {
      solo: [
        "se echa la corrida encima",
        "se corre sobre su propio cuerpo",
        "se acaba sobre su estómago"
      ],
      target: [
        "le echa la corrida a",
        "acaba sobre",
        "le dispara la corrida a"
      ]
    },
    lickpussy: {
      solo: [
        "se lame el coño a sí mismo(a)",
        "se da placer oral con su propia lengua",
        "se chupa el coño frente al espejo"
      ],
      target: [
        "le lame el coño a",
        "se pone a lamer el coño de",
        "le come el coño a"
      ]
    },
    lickdick: {
      solo: [
        "se lame la polla a sí mismo(a)",
        "se chupa la polla en solitario",
        "se traga su propia polla"
      ],
      target: [
        "le lame la polla a",
        "se deleita lamiendo la polla de",
        "le chupa la polla a"
      ]
    },
    lickass: {
      solo: [
        "se lame el culo a sí mismo(a)",
        "se da placer oral anal en solitario",
        "se chupa el culo frente al espejo"
      ],
      target: [
        "le lame el culo a",
        "se pone a lamer el culo de",
        "le come el culo a"
      ]
    },
    handjob: {
      solo: [
        "se hace una paja manual",
        "se masturba la polla con la mano",
        "se da una paja lenta y sabrosa"
      ],
      target: [
        "le hace una paja manual a",
        "le masturba la polla a",
        "le soba la polla a"
      ]
    },
    grope: {
      solo: [
        "se agarra las nalgas a sí mismo(a)",
        "se soba las nalgas con lujuria",
        "se aprieta el culo frente al espejo"
      ],
      target: [
        "le agarra las nalgas a",
        "le soba las nalgas a",
        "le aprieta el culo a"
      ]
    },
    cum: {
      solo: [
        "se corre en su propia mano",
        "se acaba en solitario",
        "se viene con un orgasmo intenso"
      ],
      target: [
        "viola a",
        "se corre dentro de",
        "acaba dentro de"
      ]
    },
    fingering: {
      solo: [
        "se dedea el coño a sí mismo(a)",
        "se mete los dedos en solitario",
        "se explora con los dedos"
      ],
      target: [
        "le dedea el coño a",
        "le mete los dedos a",
        "le trabaja el coño con los dedos a"
      ]
    },
    creampie: {
      solo: [
        "se hace un creampie a sí mismo(a)",
        "se acaba dentro de su propio cuerpo",
        "se llena de corrida en solitario"
      ],
      target: [
        "le hace un creampie a",
        "acaba dentro de",
        "le llena el coño de corrida a"
      ]
    },
    facesitting: {
      solo: [
        "se sienta en su propia cara",
        "se aplasta la cara con el coño",
        "se da placer facial en solitario"
      ],
      target: [
        "se sienta en la cara de",
        "le aplasta la cara con el coño a",
        "le hace facesitting a"
      ]
    },
    futanari: {
      solo: [
        "se muestra su futanari en el espejo",
        "se transforma en futanari en solitario",
        "luce su futanari frente a la cámara"
      ],
      target: [
        "le muestra su futanari a",
        "se transforma en futanari para",
        "le enseña su futanari a"
      ]
    },
    pegging: {
      solo: [
        "se hace pegging a sí mismo(a)",
        "se penetra con arnés en solitario",
        "se da por el culo con un arnés"
      ],
      target: [
        "le hace pegging a",
        "lo penetra con arnés a",
        "le da por el culo con arnés a"
      ]
    },
    bondage: {
      solo: [
        "se ata a sí mismo(a) con cuerdas",
        "se amarra en solitario",
        "se somete a bondage frente al espejo"
      ],
      target: [
        "ata a",
        "lo amarra con cuerdas a",
        "lo somete a bondage a"
      ]
    },
    deepthroat: {
      solo: [
        "se hace garganta profunda a sí mismo(a)",
        "se la mete hasta la garganta",
        "se traga su propia polla hasta el fondo"
      ],
      target: [
        "le hace garganta profunda a",
        "se la mete hasta la garganta a",
        "le traga la polla hasta el fondo a"
      ]
    },
    thighjob: {
      solo: [
        "se hace sexo entre muslos a sí mismo(a)",
        "se da una rusa con los muslos",
        "se estimula entre sus propios muslos"
      ],
      target: [
        "le hace sexo entre muslos a",
        "le da una rusa con los muslos a",
        "le hace una thighjob a"
      ]
    },
    yaoi: {
      solo: [
        "protagoniza una escena yaoi en solitario",
        "se graba un yaoi consigo mismo(a)",
        "practica yaoi frente al espejo"
      ],
      target: [
        "protagoniza una escena yaoi con",
        "hace yaoi con",
        "se enreda en un yaoi con"
      ]
    },
    bukkake: {
      solo: [
        "se hace un bukkake a sí mismo(a)",
        "se acaba múltiples veces encima",
        "se cubre de corrida en solitario"
      ],
      target: [
        "le hace un bukkake a",
        "acaba múltiples veces sobre",
        "le cubre la cara de corrida a"
      ]
    },
    orgy: {
      solo: [
        "organiza una orgía imaginaria consigo mismo(a)",
        "se une a una orgía en solitario",
        "simula una orgía frente al espejo"
      ],
      target: [
        "organiza una orgía con",
        "se une a una orgía con",
        "monta una orgía con"
      ]
    },
    grabboobs: {
      solo: [
        "se agarra las tetas a sí mismo(a)",
        "se aprieta las tetas con lujuria",
        "se soba las tetas frente al espejo"
      ],
      target: [
        "le agarra las tetas a",
        "le aprieta las tetas a",
        "le soba las tetas a"
      ]
    },
    blowjob: {
      solo: [
        "se mama la polla a sí mismo(a)",
        "se hace una mamada en solitario",
        "se chupa la polla hasta el fondo"
      ],
      target: [
        "le mama la polla a",
        "le hace una mamada a",
        "le chupa la polla a"
      ]
    },
    boobjob: {
      solo: [
        "se hace una rusa a sí mismo(a)",
        "se da una rusa con sus propias tetas",
        "se estimula con sus tetas"
      ],
      target: [
        "le hace una rusa a",
        "le da una rusa a",
        "le hace una boobjob a"
      ]
    },
    fap: {
      solo: [
        "se hace una paja pensando en su crush",
        "se masturba mirando el espejo",
        "se da una paja viendo anime"
      ],
      target: [
        "se hace una paja pensando en",
        "se masturba mirando a",
        "se da una paja dedicada a"
      ]
    },
    footjob: {
      solo: [
        "se hace una paja con los pies a sí mismo(a)",
        "se estimula la polla con sus propios pies",
        "se da un footjob en solitario"
      ],
      target: [
        "le hace una paja con los pies a",
        "le estimula la polla con los pies a",
        "le da un footjob a"
      ]
    },
    squirting: {
      solo: [
        "hace que se corra a chorros a sí mismo(a)",
        "se provoca squirting en solitario",
        "se corre a chorros frente al espejo"
      ],
      target: [
        "hace que se corra a chorros a",
        "le provoca squirting a",
        "le hace squirting a"
      ]
    }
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
    ", convencide de que salió mejor en su cabeza.",
    ", mientras nadie entiende por qué lo hace en voz alta.",
    ", y el eco de su propia voz lo delata.",
    ", con una sonrisa que no puede ocultar.",
    ", como si fuera la última vez que lo hace.",
    ", y luego se pregunta por qué lo hizo.",
    ", con el chat entero en silencio incómodo.",
    ", y suspira como si hubiera terminado un maratón.",
    ", mientras el grupo intenta procesar lo que vio."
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
    ", y {target} queda con más preguntas que respuestas.",
    ", con {target} sin saber dónde meterse.",
    ", y {target} lamenta haber abierto el chat.",
    ", mientras {target} intenta borrar lo que acaba de leer.",
    ", y {target} se pregunta si esto es legal.",
    ", con {target} deseando no haber sido mencionado.",
    ", y {target} siente que su reputación cae al vacío.",
    ", mientras {target} busca la salida más cercana.",
    ", y {target} decide que ya fue suficiente internet por hoy."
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
      await ctx.reply(
        "🔞 El modo NSFW está *desactivado* en este grupo. Un administrador debe activarlo con *.nsfw on*."
      );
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
    const sceneEntry = NSFW_PHRASES.scenes[type as keyof typeof NSFW_PHRASES.scenes];
    const scenePhrases = targetJid
      ? sceneEntry?.target || [`se dispone a ${description.toLowerCase()} con`]
      : sceneEntry?.solo || [`se dispone a ${description.toLowerCase()} en solitario`];
    const phrase = `\`${senderName}\` ${
      scenePhrases[Math.floor(Math.random() * scenePhrases.length)]
    }${
      targetJid
        ? NSFW_PHRASES.targetEndings[
            Math.floor(Math.random() * NSFW_PHRASES.targetEndings.length)
          ].replaceAll("{target}", targetLabel || "")
        : NSFW_PHRASES.soloEndings[
            Math.floor(Math.random() * NSFW_PHRASES.soloEndings.length)
          ]
    }`;
    const rawCaption = phrase;
    const caption = applyGender(rawCaption, senderGender);
    const captionWithFooter = `${caption}\n\n> Powered By *${settings.name}*`;
    const mentions = targetJid && targetLabel?.startsWith("@")
      ? [targetMentionJid || targetJid]
      : [];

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
