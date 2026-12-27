import { settings } from "#settings";
import { UserJid, normalizeNumber, unwrapMessage } from "#helper";
import type { Context } from "#context";

export const ANIME_PHRASES = {
  bored: [
    "{sender} se recuesta cansade de la rutina diaria.",
    "{sender} bosteza profundamente mientras mira fijamente al techo por puro aburrimiento.",
    "{sender} se queda mirando la nada, esperando que pase algo interesante.",
    "{sender} ya terminó de revisar el chat y ahora contempla su existencia.",
    "{sender} se acomoda en el sillón como si tuviera planes... pero no los tiene.",
    "{sender} abre la nevera por quinta vez, esperando que aparezca algo emocionante.",
    "{sender} mira el reloj y descubre que solo han pasado dos minutos.",
    "{sender} suspira tan fuerte que hasta el silencio se aburre.",
    "{sender} se tumba a descansar de no hacer absolutamente nada.",
    "{sender} cambia de posición y sigue igual de aburride.",
    "{sender} busca algo que hacer, se cansa de buscar y vuelve a descansar.",
    "{sender} mira al techo esperando que el techo cuente un chisme.",
    "{sender} se queda en pausa, como si alguien hubiera olvidado darle continuar.",
    "{sender} empieza a contar las baldosas para combatir el aburrimiento.",
    "{sender} se pregunta si dormir cuenta como un plan emocionante.",
    "{sender} se sienta, se levanta y se vuelve a sentar porque no hay nada mejor.",
    "{sender} revisa el celular, lo bloquea y lo vuelve a revisar tres segundos después.",
    "{sender} se queda viendo la pared; por ahora es lo más interesante del día.",
    "{sender} está tan aburride que hasta sus pensamientos caminan despacio.",
    "{sender} se envuelve en una manta y espera que la diversión llegue sola.",
    "{sender} hace un recorrido por la casa sin recordar qué estaba buscando.",
    "{sender} lanza un suspiro dramático porque la rutina no piensa cambiar.",
    "{sender} se recuesta con la energía de quien ya hizo demasiado hoy: nada.",
    "{sender} intenta entretenerse, pero hasta su imaginación pidió descanso.",
    "{sender} mira por la ventana como protagonista de un anime sin presupuesto.",
    "{sender} se queda quiete esperando una notificación que salve la tarde.",
    "{sender} se estira con pereza y vuelve exactamente a la misma posición.",
    "{sender} declara oficialmente que hoy todo está demasiado tranquilo.",
    "{sender} piensa en hacer algo productivo y decide pensarlo mañana.",
    "{sender} le pone cara de aburrimiento a una tarde que no termina nunca."
  ],
  kiss: [
    "{sender} practica cómo dar besos con su almohada.",
    "{sender} manda un beso al aire y espera que llegue a su destino.",
    "{sender} se pone roje antes de animarse a dar un beso.",
    "{sender} prepara los labios como si estuviera en la escena final de un anime.",
    "{sender} ensaya un beso frente al espejo y luego finge que nadie lo vio.",
    "{sender} reparte un beso con más cariño que puntería.",
    "{sender} cierra los ojos y deja que el momento haga lo suyo.",
    "{sender} guarda un beso para alguien especial, pero se le escapa uno.",
    "{sender} se acerca despacito para robar un beso de película.",
    "{sender} manda un beso tan dulce que debería venir con advertencia.",
    "{sender} se arma de valor y deja un besito lleno de cariño.",
    "{sender} practica su mejor pose romántica antes del beso.",
    "{sender} lanza un beso y se esconde detrás de sus propias manos.",
    "{sender} convierte un simple beso en una escena digna de anime.",
    "{sender} deja un beso suave y luego actúa como si nada hubiera pasado.",
    "{sender} se acerca con timidez y regala un beso de esos que dan paz.",
    "{sender} manda un beso con todo el drama de una despedida bajo la lluvia.",
    "{sender} llena el chat de cariño con un beso inesperado.",
    "{sender} se acomoda el cabello antes de dar su beso más elegante.",
    "{sender} da un beso tan rápido que casi parece una misión secreta.",
    "{sender} junta valor, se acerca y deja un beso lleno de ternura.",
    "{sender} sonríe con nervios después de dar un beso.",
    "{sender} practica un beso con su almohada; la almohada no se queja.",
    "{sender} envía un beso volador con destino al corazón de alguien.",
    "{sender} se pone en modo romance y reparte un beso de película.",
    "{sender} deja un beso en el aire y espera que el universo lo entregue.",
    "{sender} se acerca de puntitas para dar un beso sorpresa.",
    "{sender} da un besito y se queda esperando los créditos finales.",
    "{sender} tiene tanto cariño guardado que lo convierte en un beso.",
    "{sender} da un beso tímido y se va caminando como si nada."
  ],
  solo: [
    "{sender} se prepara mentalmente y por fin se anima a {action}.",
    "{sender} decide que hoy es un buen día para {action}.",
    "{sender} intenta {action} con la confianza de quien no leyó las instrucciones.",
    "{sender} se toma muy en serio su nuevo plan: {action}.",
    "{sender} respira hondo, mira al horizonte y empieza a {action}.",
    "{sender} practica {action} como si mañana tuviera un examen.",
    "{sender} lo da todo para {action}, aunque nadie se lo haya pedido.",
    "{sender} se deja llevar por el momento y termina por {action}.",
    "{sender} hace una pausa dramática antes de {action}.",
    "{sender} se concentra tanto en {action} que olvida qué estaba haciendo.",
    "{sender} lleva {action} a otro nivel, principalmente por accidente.",
    "{sender} se arma de valor para {action} frente a todo el grupo.",
    "{sender} empieza con mucha seguridad a {action}; ya veremos cómo termina.",
    "{sender} convierte {action} en el evento más importante de la tarde.",
    "{sender} hace como que sabe lo que hace mientras intenta {action}.",
    "{sender} se pone en modo protagonista y se dispone a {action}.",
    "{sender} encuentra la paz interior justo antes de {action}.",
    "{sender} se distrae a mitad de {action}, pero sigue adelante.",
    "{sender} decide improvisar y descubre una nueva forma de {action}.",
    "{sender} se prepara para {action} como si hubiera música épica de fondo.",
    "{sender} pone su mejor cara y se lanza a {action}.",
    "{sender} hace una entrada triunfal antes de {action}.",
    "{sender} se toma un segundo para procesarlo y luego va a {action}.",
    "{sender} intenta {action} con una determinación completamente innecesaria.",
    "{sender} actúa con tanta convicción que casi parece un plan.",
    "{sender} se deja llevar y convierte {action} en toda una aventura.",
    "{sender} hace lo posible por {action} sin perder la compostura.",
    "{sender} aprovecha que nadie mira para ponerse a {action}.",
    "{sender} anuncia que va a {action}; el grupo contiene la respiración.",
    "{sender} se da ánimos en voz baja antes de {action}.",
    "{sender} arranca con {action} y le pone más empeño del necesario.",
    "{sender} hace una pequeña pausa para recordar cómo se supone que debe {action}.",
    "{sender} se pone en marcha para {action}, con resultados impredecibles.",
    "{sender} decide probar algo nuevo y termina por {action}.",
    "{sender} se concentra en {action} con toda la seriedad del mundo.",
    "{sender} lleva un rato pensando en {action}; por fin llegó el momento.",
    "{sender} se anima a {action} y espera que todo salga bien.",
    "{sender} pone cara de experte y se dispone a {action}.",
    "{sender} empieza a {action} como si hubiera ensayado toda la semana.",
    "{sender} hace de {action} una experiencia que nadie va a olvidar."
  ],
  target: [
    "{sender} se acerca a {target} con la intención de {action}.",
    "{sender} reúne valor y se anima a {action} junto a {target}.",
    "{sender} sorprende a {target} justo cuando menos se lo esperaba.",
    "{sender} convence a {target} de acompañarle en una pequeña aventura.",
    "{sender} mira a {target}, sonríe y empieza a {action}.",
    "{sender} y {target} se encuentran en medio de una escena digna de anime.",
    "{sender} le propone a {target} {action}; la respuesta queda en suspenso.",
    "{sender} aparece junto a {target} con un plan que probablemente improvisó.",
    "{sender} se acerca a {target} como protagonista de una comedia romántica.",
    "{sender} consigue que {target} se una a su ocurrencia de {action}.",
    "{sender} y {target} comparten un momento que nadie en el grupo vio venir.",
    "{sender} toma aire y se prepara para {action} con {target}.",
    "{sender} invita a {target} a protagonizar esta escena.",
    "{sender} y {target} hacen equipo para {action}; el resultado es impredecible.",
    "{sender} se acerca con cuidado a {target} antes de {action}.",
    "{sender} le dedica a {target} un momento digno de su anime favorito.",
    "{sender} le hace una seña a {target} y le propone {action}.",
    "{sender} logra convencer a {target}; comienza la aventura.",
    "{sender} y {target} se roban la escena sin siquiera intentarlo.",
    "{sender} busca a {target} para compartir un momento de {action}.",
    "{sender} aparece de repente y arrastra a {target} a la situación.",
    "{sender} y {target} convierten {action} en un recuerdo para el grupo.",
    "{sender} se arma de valor y comparte esta escena con {target}.",
    "{sender} espera a que {target} mire y entonces empieza {action}.",
    "{sender} y {target} protagonizan una escena que merece música dramática.",
    "{sender} le ofrece a {target} participar en su plan; no acepta un no tan fácil.",
    "{sender} comparte con {target} una escena tierna, caótica o ambas.",
    "{sender} y {target} se entienden sin decir una palabra y empiezan a {action}.",
    "{sender} planeó sorprender a {target}; la improvisación hizo el resto.",
    "{sender} consigue que {target} se ría antes de que termine la escena."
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

async function fetchReaction(type: string): Promise<{ description: string; video: Buffer }> {
  const baseUrl = settings.apis?.stephany?.url || "https://api.stephany.shop";
  const endpoint = new URL("/anime/interaction", baseUrl);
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
    const video = Buffer.from(await response.arrayBuffer());
    if (!video.length || video.length > 32 * 1024 * 1024) {
      throw new Error("El video está vacío o supera el tamaño permitido");
    }
    return { description: data.result.description, video };
  } finally {
    clearTimeout(mediaTimer);
  }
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
    let targetLabel: string | null = null;
    if (targetCandidate) {
      const resolved = await UserJid(ctx.client, ctx.chat, targetCandidate);
      targetJid = resolved.pn || targetCandidate;
      if (normalizeNumber(targetJid) === normalizeNumber(ctx.senderJid)) targetJid = null;
      if (targetJid) targetLabel = `@${normalizeNumber(targetJid)}`;
    }

    const { description, video } = await fetchReaction(type);
    const phraseSet = targetJid
      ? ANIME_PHRASES.target
      : type === "bored" || type === "kiss"
        ? ANIME_PHRASES[type]
        : ANIME_PHRASES.solo;
    const phrases = phraseSet;
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    const senderName = ctx.user.pushName || ctx.msg.pushName || "Usuario";
    const caption = phrase
      .replaceAll("{sender}", `\`${senderName}\``)
      .replaceAll("{action}", description.toLowerCase())
      .replaceAll("{target}", targetLabel || "")
      .concat(`\n\n> Powered By *${settings.name}*`);
    const mentions = targetJid ? [targetJid, ctx.senderJid] : [ctx.senderJid];

    await ctx.client.sendMessage(
      ctx.chat,
      { video, gifPlayback: true, caption, mentions },
      { quoted: ctx.msg as any }
    );
  } catch (error) {
    console.error(`Error en reacción anime '${type}':`, error);
    await ctx.reply("◈ No pude obtener esa reacción anime. Inténtalo de nuevo más tarde.");
  }
}
