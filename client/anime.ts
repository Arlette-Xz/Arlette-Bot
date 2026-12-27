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

const ANIME_PHRASES = {
  bored: [
    "{sender} se recuesta cansade de la rutina diaria.",
    "{sender} bosteza profundamente mientras mira fijamente al techo por puro aburrimiento.",
    "{sender} revisa el celular, lo bloquea y vuelve a revisarlo tres segundos después.",
    "{sender} mira el reloj y descubre que solo han pasado dos minutos.",
    "{sender} se pregunta si dormir cuenta como un plan emocionante.",
    "{sender} cuenta las baldosas para combatir el aburrimiento.",
    "{sender} se estira con pereza y vuelve exactamente a la misma posición.",
    "{sender} mira por la ventana como protagonista de un anime sin presupuesto.",
    "{sender} piensa en hacer algo productivo y decide pensarlo mañana.",
    "{sender} suspira tan fuerte que hasta el silencio se aburre.",
    "{sender} se queda mirando la nada, esperando que pase algo interesante.",
    "{sender} ya terminó de revisar el chat y ahora contempla su existencia.",
    "{sender} se acomoda en el sillón como si tuviera planes... pero no los tiene.",
    "{sender} abre la nevera por quinta vez, esperando que aparezca algo emocionante.",
    "{sender} se tumba a descansar de no hacer absolutamente nada.",
    "{sender} cambia de posición y sigue igual de aburride.",
    "{sender} busca algo que hacer, se cansa de buscar y vuelve a descansar.",
    "{sender} mira al techo esperando que el techo cuente un chisme.",
    "{sender} se queda en pausa, como si alguien hubiera olvidado darle continuar.",
    "{sender} se sienta, se levanta y se vuelve a sentar porque no hay nada mejor.",
    "{sender} revisa el celular, lo bloquea y lo vuelve a revisar tres segundos después.",
    "{sender} se queda viendo la pared; por ahora es lo más interesante del día.",
    "{sender} está tan aburride que hasta sus pensamientos caminan despacio.",
    "{sender} se envuelve en una manta y espera que la diversión llegue sola.",
    "{sender} hace un recorrido por la casa sin recordar qué estaba buscando.",
    "{sender} lanza un suspiro dramático porque la rutina no piensa cambiar.",
    "{sender} se recuesta con la energía de quien ya hizo demasiado hoy: nada.",
    "{sender} intenta entretenerse, pero hasta su imaginación pidió descanso.",
    "{sender} se queda quiete esperando una notificación que salve la tarde.",
    "{sender} declara oficialmente que hoy todo está demasiado tranquilo.",
    "{sender} le pone cara de aburrimiento a una tarde que no termina nunca."
  ],
  kiss: [
    "{sender} practica cómo dar besos con su almohada.",
    "{sender} ensaya un beso frente al espejo y finge que nadie le vio.",
    "{sender} manda un beso al aire y espera que llegue a su destino.",
    "{sender} se pone roje antes de animarse a dar un beso.",
    "{sender} practica su mejor pose romántica antes del beso.",
    "{sender} se acerca despacito para robar un beso de película.",
    "{sender} lanza un beso y se esconde detrás de sus propias manos.",
    "{sender} da un besito y se queda esperando los créditos finales.",
    "{sender} guarda un beso para alguien especial, pero se le escapa uno.",
    "{sender} se acomoda el cabello antes de dar su beso más elegante.",
    "{sender} cierra los ojos y deja que el momento haga lo suyo.",
    "{sender} se acerca despacito para robar un beso de película.",
    "{sender} manda un beso tan dulce que debería venir con advertencia.",
    "{sender} se arma de valor y deja un besito lleno de cariño.",
    "{sender} convierte un simple beso en una escena digna de anime.",
    "{sender} deja un beso suave y luego actúa como si nada hubiera pasado.",
    "{sender} se acerca con timidez y regala un beso de esos que dan paz.",
    "{sender} manda un beso con todo el drama de una despedida bajo la lluvia.",
    "{sender} llena el chat de cariño con un beso inesperado.",
    "{sender} da un beso tan rápido que casi parece una misión secreta.",
    "{sender} junta valor, se acerca y deja un beso lleno de ternura.",
    "{sender} sonríe con nervios después de dar un beso.",
    "{sender} practica un beso con su almohada; la almohada no se queja.",
    "{sender} envía un beso volador con destino al corazón de alguien.",
    "{sender} se pone en modo romance y reparte un beso de película.",
    "{sender} deja un beso en el aire y espera que el universo lo entregue.",
    "{sender} se acerca de puntitas para dar un beso sorpresa.",
    "{sender} tiene tanto cariño guardado que lo convierte en un beso.",
    "{sender} da un beso tímido y se va caminando como si nada."
  ],
  scenes: {
    bored: ["se recuesta cansade de la rutina diaria", "bosteza profundamente mientras mira fijamente al techo por puro aburrimiento"],
    kiss: ["practica cómo dar besos con su almohada", "lanza un beso al aire y espera que llegue a su destino"],
    peek: ["se asoma detrás de la puerta para averiguar qué está pasando", "espía la conversación con la discreción de una alarma de incendios"],
    comfort: ["se sienta cerca y ofrece compañía sin hacer preguntas", "prepara una mantita y un discurso de ánimo que olvidó a mitad de camino"],
    thinkhard: ["se queda mirando al vacío intentando resolver el sentido de la vida", "le da tantas vueltas al asunto que ya no recuerda cuál era la pregunta"],
    curious: ["se acerca al chisme con los ojos bien abiertos", "hace una pregunta y se prepara para otras veinte respuestas"],
    sniff: ["olfatea el aire como detective buscando pistas", "sigue un aroma misterioso como si estuviera resolviendo un caso"],
    stare: ["mira fijamente sin pestañear y deja a todos preguntándose por qué", "se queda mirando un punto fijo como si acabara de descubrir un secreto"],
    trip: ["tropieza con el aire y culpa al suelo", "da un paso en falso y convierte la caída en una coreografía"],
    blowkiss: ["lanza un beso al aire con puntería cuestionable", "manda un beso volador y lo despide con la mano"],
    snuggle: ["se acurruca entre las mantas hasta convertirse en un burrito", "busca el rincón más cómodo y se instala como si pagara alquiler"],
    angry: ["cruza los brazos y frunce el ceño con dramatismo", "se pone en modo tormenta, aunque solo quería que le guardaran un postre"],
    bleh: ["saca la lengua con una expresión de absoluta seriedad", "hace una mueca y luego se ríe de su propia actuación"],
    clap: ["aplaude con entusiasmo hasta por las cosas más pequeñas", "organiza una ovación para sí misme por haber llegado hasta aquí"],
    coffee: ["se prepara un café como si fuera el ritual que salvará el día", "abraza su taza y recupera poco a poco el alma"],
    dramatic: ["se lleva una mano a la frente como si acabara de recibir una noticia trágica", "convierte un pequeño inconveniente en el final de temporada"],
    drunk: ["camina en zigzag y decide que sentarse es una gran idea", "confunde la puerta con una pared y pide un vaso de agua"],
    cold: ["se envuelve en una manta y deja solo los ojos al descubierto", "tiembla de frío mientras busca otro suéter que ponerse"],
    impregnate: ["anuncia un giro familiar digno de una telenovela y deja a todos en suspenso", "se imagina un futuro lleno de pañales y discusiones sobre nombres"],
    kisscheek: ["se acerca de puntitas y deja un beso en la mejilla", "regala un beso en la mejilla y luego se pone roje"],
    sing: ["canta con tanta pasión que hasta el micrófono imaginario pide descanso", "interpreta su canción favorita como si estuviera en un concierto"],
    tickle: ["intenta hacer cosquillas y termina riéndose antes que nadie", "busca el punto débil con la concentración de un científico"],
    scream: ["suelta un grito que espanta hasta sus propios pensamientos", "grita con dramatismo y luego pregunta si alguien escuchó"],
    push: ["empuja con suavidad y termina perdiendo el equilibrio", "da un empujoncito juguetón y se aleja como si nada"],
    nope: ["niega con la cabeza antes de escuchar la pregunta completa", "cruza los brazos y responde que no con todo el cuerpo"],
    jump: ["salta de emoción y aterriza con una pose que no había planeado", "da un brinco tan alto que por un segundo olvida la gravedad"],
    heat: ["se abanica con la primera cosa que encuentra", "busca la sombra más cercana y declara que el sol se pasó de intenso"],
    gaming: ["se concentra en la partida y le habla a la pantalla como si pudiera oírle", "celebra una victoria y culpa al control por la derrota anterior"],
    draw: ["hace un dibujo con tanta confianza que ni quien lo dibujó sabe qué es", "agarra un lápiz y deja que la imaginación tome el control"],
    call: ["hace una llamada y ensaya el saludo antes de que contesten", "mira el teléfono, respira hondo y por fin marca el número"],
    laugh: ["se ríe tan fuerte que olvida cuál era el chiste", "intenta contener la risa y termina haciendo más ruido"],
    love: ["mira al horizonte con una sonrisa llena de cariño", "se guarda un momento para pensar en alguien especial"],
    pout: ["hace un puchero tan convincente que casi consigue un premio", "infla las mejillas y espera que alguien pregunte qué pasó"],
    punch: ["lanza un puñetazo al aire como si entrenara para un torneo de anime", "practica un golpe de película y termina saludando al vacío"],
    run: ["sale corriendo como si hubiera recordado algo importantísimo", "corre a toda velocidad y no recuerda hacia dónde iba"],
    sad: ["baja la mirada y deja escapar un suspiro silencioso", "se queda en un rincón con una canción triste sonando en su cabeza"],
    scared: ["se esconde detrás de sus propias manos al escuchar un ruido", "mira a ambos lados y se aferra a la manta por si acaso"],
    seduce: ["lanza una mirada coqueta y luego se pone nerviose", "intenta una pose seductora y termina riéndose de sí misme"],
    shy: ["se cubre la cara con las manos y asoma un ojo para mirar", "se sonroja y busca dónde esconderse sin dejar el chat"],
    sleep: ["se queda dormide a mitad de una conversación", "se acomoda la almohada y desaparece en una siesta legendaria"],
    smoke: ["hace una pose dramática entre una nube de humo de utilería", "se abanica para despejar el humo imaginario de la escena"],
    spit: ["escupe a un lado con tanta exageración que parece una escena del oeste", "hace una mueca y escupe al suelo como villane de caricatura"],
    step: ["da un paso firme como si acabara de tomar una decisión histórica", "pisa con cuidado y mira el suelo por si acaso"],
    think: ["se queda en silencio buscando una respuesta en lo más profundo de su mente", "mira al techo mientras piensa qué iba a hacer"],
    walk: ["camina sin prisa como si el mundo estuviera en cámara lenta", "sale a dar una vuelta y regresa por algo que olvidó"],
    hug: ["abre los brazos y ofrece un abrazo que dura más de lo planeado", "se acerca con cuidado y da un abrazo de esos que arreglan el día"],
    kill: ["adopta una pose de villane de anime mientras suena música dramática", "ensaya una entrada intimidante y termina tropezando con su propia capa"],
    eat: ["prueba un bocado y decide que necesita otro para estar segure", "se sirve un plato enorme y lo defiende como un tesoro"],
    wink: ["guiña un ojo con confianza y luego guiña los dos por accidente", "intenta un guiño misterioso y acaba con una sonrisa nerviosa"],
    pat: ["da unas palmaditas suaves en la cabeza con cuidado", "acaricia la cabeza con tanta ternura que se le olvida qué iba a decir"],
    happy: ["da pequeños saltos porque no puede guardar la emoción", "sonríe tanto que las mejillas empiezan a pedir descanso"],
    bully: ["molesta juguetonamente y se va antes de que le devuelvan la broma", "hace una travesura inofensiva y pone cara de no haber sido"],
    bite: ["intenta dar un mordisquito y termina pidiendo algo de comer", "muerde una galleta con la energía de quien tenía hambre desde ayer"],
    blush: ["se sonroja hasta las orejas y mira hacia otro lado", "intenta disimular el rubor, pero su cara le delata"],
    wave: ["saluda con tanta energía que casi se le desprende el brazo", "hace un saludo tímido y luego otro para asegurarse de que le vieron"],
    bath: ["prepara un baño relajante y se queda jugando con la espuma", "sale del baño con el cabello hecho una nube"],
    smug: ["sonríe con aire presumido como si hubiera ganado un campeonato", "se acomoda el cuello y espera que alguien note su gran logro"],
    smile: ["regala una sonrisa pequeña que termina alegrando el ambiente", "sonríe con tanta calma que parece conocer el final de la historia"],
    highfive: ["levanta la mano para chocar los cinco y calcula mal la distancia", "celebra con un choque de manos que se escucha en todo el chat"],
    handhold: ["extiende la mano con timidez y espera que alguien la tome", "entrelaza los dedos con cuidado, como en una escena romántica"],
    cringe: ["recuerda algo vergonzoso de hace años y se tapa la cara", "presencia una escena incómoda y desea poder desaparecer"],
    bonk: ["da un golpecito de caricatura y luego revisa que todo esté bien", "se da un bonk a sí misme por olvidar dónde dejó las llaves"],
    cry: ["solloza bajito, sintiendo un nudo en la garganta", "se seca las lágrimas con la manga e intenta recuperar la compostura"],
    lick: ["prueba la crema del pastel con un dedo antes de servirlo", "se relame al ver su comida favorita y finge que nadie lo notó"],
    slap: ["lanza una bofetada de caricatura al aire y posa para la cámara", "hace el gesto de una bofetada dramática y se queda esperando el eco"],
    dance: ["baila con pasos inventados y una confianza envidiable", "se mueve al ritmo de una canción que solo suena en su cabeza"],
    cuddle: ["se acurruca con una manta y no piensa salir de ahí", "se pega a un cojín como si fuera su mejor amigue"],
    yawn: ["bosteza tan profundamente que contagia el sueño a todo el grupo", "intenta cubrirse la boca al bostezar y casi se desencaja la mandíbula"],
    talk: ["empieza a hablar y se olvida por completo de cuál era el tema", "cuenta una historia con tantos detalles que parece una serie"],
    study: ["abre los apuntes con determinación y se distrae a los dos minutos", "subraya una frase y siente que ya avanzó muchísimo"],
    sneeze: ["estornuda de repente y mira alrededor para ver quién lo escuchó", "intenta aguantar el estornudo y termina haciendo una mueca extraña"],
    sick: ["se envuelve en una manta y pide té como si fuera medicina mágica", "se queda en cama con cara de necesitar sopa y mimos"],
    psycho: ["interpreta a un personaje misterioso de anime de suspenso", "pone una sonrisa inquietante y luego saluda con total normalidad"],
    scrub: ["frota la superficie con tanta energía que casi la deja reluciente", "se pone a restregar como si estuviera en una competencia de limpieza"],
    poke: ["da un toquecito con el dedo y espera una reacción", "pica suavemente y esconde la mano como si nadie hubiera visto"],
    lewd: ["se sonroja al notar lo sugerente del momento y cambia de tema", "se abanica con nervios y trata de recuperar la compostura"],
    kisshead: ["deja un beso suave en la cabeza y acomoda el cabello", "se inclina con ternura para dar un beso en la frente"],
    kicked: ["recibe una patada de caricatura y sale girando fuera de escena", "sale volando como personaje de anime, sin un rasguño y con estilo"],
    facepalm: ["se cubre la cara con la mano al recordar lo que acaba de hacer", "hace facepalm tan despacio que parece una escena en cámara lenta"],
    cook: ["prueba la comida y le añade un ingrediente que nadie pidió", "se pone el delantal y cocina con la confianza de un chef de anime"],
    boop: ["da un toquecito en la nariz y se queda esperando el estornudo", "estira el dedo con cuidado para hacer un boop sorpresa"],
    fistbump: ["extiende el puño y celebra el choque como una gran victoria", "choca los puños con tanta emoción que casi se le cae el teléfono"],
    piggyback: ["se ofrece a llevar a alguien a cuestas y calcula mal el esfuerzo", "sube a alguien a su espalda y avanza con paso triunfal"],
    sharefood: ["ofrece un bocado de su comida aunque ya se arrepintió un poquito", "comparte su último snack y espera que valoren el sacrificio"],
    protect: ["se pone delante con pose heroica para proteger a sus amistades", "levanta un escudo imaginario y promete que todo estará bien"],
    scold: ["regaña con el dedo levantado y una seriedad difícil de mantener", "da un sermón larguísimo y olvida cuál era el motivo"],
    tease: ["hace una broma juguetona y sale corriendo antes de la respuesta", "molesta un poquito y luego ofrece una sonrisa inocente"],
    jealous: ["cruza los brazos al ver que alguien más recibe atención", "intenta disimular los celos, pero su mirada lo dice todo"],
    celebrate: ["salta de alegría como si acabara de ganar un torneo", "lanza confeti imaginario y festeja hasta su propia sombra"],
    salute: ["hace un saludo militar tan serio que parece estar en una misión", "se cuadra y saluda como si acabaran de ascenderle"],
    bow: ["hace una reverencia elegante y casi pierde el equilibrio", "se inclina con tanta solemnidad que espera aplausos al levantarse"],
    spin: ["da una vuelta de emoción y termina un poco mareade", "gira sobre sí misme como si acabara de recibir buenas noticias"],
    pose: ["hace una pose dramática y espera que alguien saque una foto", "se queda congelade en su mejor pose de protagonista"],
    flex: ["presume los músculos y pregunta si se nota el entrenamiento", "flexiona los brazos con una confianza que no necesita pruebas"],
    apologize: ["junta las manos y pide perdón con cara de arrepentimiento", "se disculpa con tanta sinceridad que casi pide perdón otra vez"],
    pillowfight: ["lanza una almohada y declara inaugurada la batalla", "se protege detrás de un cojín mientras prepara el siguiente ataque de plumas"],
    whip: ["hace girar un látigo de utilería en una coreografía de circo", "sacude un látigo de utilería y posa como artista de espectáculo"],
    tiptoe: ["camina de puntillas para no despertar ni al gato", "avanza en silencio, aunque sus pasos hacen más ruido del esperado"],
    picnic: ["extiende una manta y prepara un picnic para una sola persona", "saca tantos snacks para el picnic que la cesta no cierra"]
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
  ],
  targetFallback: [
    "{sender} le dedica a {target} una escena de {action}.",
    "{sender} sorprende a {target} con su mejor actuación de {action}.",
    "{sender} y {target} protagonizan una escena de {action} digna de anime."
  ]
} as const;

interface InteractionResponse {
  status?: boolean;
  result?: {
    reaction?: string;
    description?: string;
    url?: string;
    video?: string;
    videoUrl?: string;
    link?: string;
    downloadUrl?: string;
  };
  data?: {
    url?: string;
    video?: string;
    videoUrl?: string;
  };
  url?: string;
  video?: string;
}

async function fetchReaction(type: string): Promise<{ description: string; video: Buffer }> {
  const stephany = new URL(
    "/anime/interaction",
    settings.apis?.stephany?.url || "https://api.stephany.shop"
  );
  stephany.searchParams.set("type", type);

  const stellar = new URL(
    "/sfw/interaction",
    settings.apis?.stellarwa?.url || "https://api.stellarwa.xyz"
  );
  stellar.searchParams.set("inter", type);
  const stellarKey = String(settings.apis?.stellarwa?.key || "").trim();
  if (stellarKey) stellar.searchParams.set("key", stellarKey);

  const errors: string[] = [];
  for (const endpoint of [stephany, stellar]) {
    const apiController = new AbortController();
    const apiTimer = setTimeout(() => apiController.abort(), 20_000);
    let data: InteractionResponse;
    try {
      const response = await fetch(endpoint, { signal: apiController.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = (await response.json()) as InteractionResponse;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      continue;
    } finally {
      clearTimeout(apiTimer);
    }

    const mediaValue =
      data.result?.url ||
      data.result?.videoUrl ||
      data.result?.video ||
      data.result?.link ||
      data.result?.downloadUrl ||
      data.data?.url ||
      data.data?.videoUrl ||
      data.data?.video ||
      data.url ||
      data.video;
    if (!data.status || !mediaValue) {
      errors.push("La API no devolvió una reacción válida");
      continue;
    }

    let mediaUrl: URL;
    try {
      mediaUrl = new URL(mediaValue);
    } catch {
      errors.push("La API devolvió una URL de video inválida");
      continue;
    }
    if (mediaUrl.protocol !== "https:") {
      errors.push("La API devolvió una URL de video inválida");
      continue;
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
        description: data.result?.description || data.result?.reaction || type,
        video
      };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(mediaTimer);
    }
  }

  throw new Error(`Fallaron las APIs de reacciones: ${errors.join("; ")}`);
}

export async function sendAnimeReaction(ctx: Context, type: string): Promise<void> {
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

    const { description, video } = await fetchReaction(type);
    const senderName = ctx.user.pushName || ctx.msg.pushName || "Usuario";
    const senderGender = db.getUser(ctx.senderJid)?.gender || ctx.user?.gender || "";
    const directPhrases =
      !targetJid && (type === "bored" || type === "kiss") ? ANIME_PHRASES[type] : null;
    const scenePhrases =
      ANIME_PHRASES.scenes[type] || [`se dispone a ${description.toLowerCase()}`];
    const phrase = directPhrases
      ? directPhrases[Math.floor(Math.random() * directPhrases.length)]
      : `\`${senderName}\` ${scenePhrases[Math.floor(Math.random() * scenePhrases.length)]}${
          targetJid
            ? ANIME_PHRASES.targetEndings[
                Math.floor(Math.random() * ANIME_PHRASES.targetEndings.length)
              ].replaceAll("{target}", targetLabel || "")
            : ANIME_PHRASES.soloEndings[
                Math.floor(Math.random() * ANIME_PHRASES.soloEndings.length)
              ]
        }`;
    const rawCaption = directPhrases
      ? phrase.replaceAll("{sender}", `\`${senderName}\``)
      : phrase;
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
    console.error(`Error en reacción anime '${type}':`, error);
    await ctx.reply("◈ No pude obtener esa reacción anime. Inténtalo de nuevo más tarde.");
  }
}
