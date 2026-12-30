import { Readable } from "node:stream";
import type { Context } from "#context";
import { cleanDeviceSuffix, lidCache } from "#helper";
import {
  createCallManager,
  createAudioPlayer,
  createAudioResource,
  entersState,
  CallStatus,
  AudioPlayerStatus,
  StreamType
} from "baileys-voip";

const API_KEY = process.env.BIG_FROG_API_KEY || "TU_API_KEY";
const API_URL = "https://bigfrog.giize.com";
const MODEL = "tutorgpt";
const VOICE = "Javier";
const SAMPLE_RATE = 16000;
const SESSION_TIME = 600000;
const MANAGER = Symbol.for("arlette.voip.manager");

type Manager = {
  calls: ReturnType<typeof createCallManager>;
  pending: Set<string>;
};

async function request(
  path: string,
  body: object | FormData,
  signal: AbortSignal
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${API_KEY}`
  };

  if (!(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(API_URL + path, {
    method: "POST",
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(120000)
    ])
  });

  if (!res.ok) {
    throw new Error(`${path}: HTTP ${res.status}`);
  }

  return res;
}

function wav(pcm: Buffer) {
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function resample(pcm: Buffer, rate: number) {
  if (rate === SAMPLE_RATE) return pcm;

  const samples = Math.floor(pcm.length / 2);
  const ratio = rate / SAMPLE_RATE;
  const output = Buffer.alloc(Math.floor(samples / ratio) * 2);

  for (let i = 0; i < output.length / 2; i++) {
    const position = i * ratio;
    const index = Math.floor(position);
    const fraction = position - index;

    const a = pcm.readInt16LE(index * 2);
    const b = pcm.readInt16LE(
      Math.min(index + 1, samples - 1) * 2
    );

    output.writeInt16LE(
      Math.round(a + (b - a) * fraction),
      i * 2
    );
  }

  return output;
}

function volume(pcm: Buffer) {
  let sum = 0;
  const samples = Math.floor(pcm.length / 2);

  if (!samples) return 0;

  for (let i = 0; i < samples; i++) {
    const value = pcm.readInt16LE(i * 2) / 32768;
    sum += value * value;
  }

  return Math.sqrt(sum / samples);
}

async function transcribe(pcm: Buffer, signal: AbortSignal) {
  const form = new FormData();

  form.append("model", "codex-transcribe");
  form.append(
    "file",
    new Blob([new Uint8Array(wav(pcm))], {
      type: "audio/wav"
    }),
    "voz.wav"
  );

  const res = await request(
    "/v1/audio/transcriptions",
    form,
    signal
  );

  const data = await res.json();

  return String(data.text || "").trim();
}

async function speak(
  player: ReturnType<typeof createAudioPlayer>,
  text: string,
  signal: AbortSignal
) {
  const res = await request("/neutts", {
    text,
    format: "sse",
    lang: "es",
    voice: VOICE
  }, signal);

  if (!res.body) throw new Error("Audio vacío");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const chunks: Buffer[] = [];

  let pending = "";
  let rate = 0;
  let finished = false;

  function consume(line: string) {
    if (!line.startsWith("data:")) return;

    const value = line.slice(5).trim();

    if (!value) return;

    if (value === "[DONE]") {
      finished = true;
      return;
    }

    const item = JSON.parse(value);

    if (item.error) {
      throw new Error(
        item.error.message || String(item.error)
      );
    }

    if (item.audio) {
      const sampleRate = Number(item.rate || rate);

      if (
        !Number.isFinite(sampleRate) ||
        sampleRate <= 0 ||
        (rate && rate !== sampleRate)
      ) {
        throw new Error("Frecuencia de audio inválida");
      }

      rate = sampleRate;
      chunks.push(Buffer.from(item.audio, "base64"));
    }
  }

  try {
    while (!finished) {
      signal.throwIfAborted();

      const { done, value } = await reader.read();

      if (done) {
        pending += decoder.decode();
        consume(pending);
        break;
      }

      pending += decoder.decode(value, { stream: true });

      const lines = pending.split("\n");

      pending = lines.pop() || "";

      for (const line of lines) {
        consume(line);
        if (finished) break;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  if (!chunks.length || !rate) {
    throw new Error("NeuTTS no devolvió audio");
  }

  signal.throwIfAborted();

  const pcm = resample(Buffer.concat(chunks), rate);

  player.play(
    createAudioResource(
      Readable.from([pcm], { objectMode: false }),
      { inputType: StreamType.Raw }
    )
  );

  await entersState(
    player,
    AudioPlayerStatus.Playing,
    15000
  );

  await entersState(
    player,
    AudioPlayerStatus.Idle,
    120000
  );
}

async function conversation(
  call: any,
  controller: AbortController
) {
  const { signal } = controller;

  const player = createAudioPlayer();
  const receiver = call.receiver.subscribe(call.peer);

  const history: {
    role: string;
    content: string;
  }[] = [];

  let chunks: Buffer[] = [];
  let started = 0;
  let lastVoice = 0;
  let active = 0;
  let busy = true;

  call.subscribe(player);

  function reset() {
    chunks = [];
    started = 0;
    lastVoice = 0;
    active = 0;
  }

  async function respond(pcm: Buffer) {
    const text = await transcribe(pcm, signal);

    if (!text) return;

    const user = {
      role: "user",
      content: text
    };

    const res = await request("/v1/chat/completions", {
      model: MODEL,
      stream: false,
      max_tokens: 220,
      messages: [
        {
          role: "system",
          content: "Eres TutorGPT, un tutor educativo por voz. Responde en español de manera natural, clara y breve. No utilices Markdown ni formatos difíciles de pronunciar."
        },
        ...history,
        user
      ]
    }, signal);

    const data = await res.json();

    const answer = String(
      data.choices?.[0]?.message?.content || ""
    ).trim();

    if (!answer) {
      throw new Error("TutorGPT devolvió una respuesta vacía");
    }

    history.push(user, {
      role: "assistant",
      content: answer
    });

    if (history.length > 10) {
      history.splice(0, history.length - 10);
    }

    await speak(player, answer, signal);
  }

  function flush() {
    if (!started || busy || signal.aborted) return;

    const pcm = Buffer.concat(chunks);
    const duration = active;

    reset();

    if (duration < 180) return;

    busy = true;

    void respond(pcm)
      .catch(error => {
        if (!signal.aborted) {
          console.error("[TUTORGPT]", error);
          controller.abort();
        }
      })
      .finally(() => {
        busy = false;
      });
  }

  receiver.on("data", (chunk: Buffer) => {
    if (busy || signal.aborted) return;

    const now = Date.now();
    const loud = volume(chunk) > 0.018;

    if (loud) {
      started ||= now;
      lastVoice = now;
      active += chunk.length / 32;
    }

    if (!started) return;

    chunks.push(chunk);

    if (now - started >= 15000) {
      flush();
    }
  });

  receiver.on("error", () => controller.abort());
  receiver.on("end", () => controller.abort());
  player.on("error", () => controller.abort());

  const timer = setInterval(() => {
    if (
      started &&
      Date.now() - lastVoice >= 500
    ) {
      flush();
    }
  }, 100);

  try {
    await speak(
      player,
      "Hola, soy TutorGPT. ¿En qué puedo ayudarte?",
      signal
    );

    busy = false;

    await new Promise<void>(resolve => {
      if (signal.aborted) return resolve();

      signal.addEventListener(
        "abort",
        () => resolve(),
        { once: true }
      );
    });
  } finally {
    clearInterval(timer);
    receiver.destroy();
    player.stop();
    reset();
    history.length = 0;
  }
}

export default {
  command: ["agente", "agent", "tutorgpt"],
  description: "Habla con TutorGPT mediante una llamada de voz.",
  example: "agente",

  async execute(melody: Context) {
    const { client: sock, chat, msg } = melody;

    const reply = (text: string) =>
      sock.sendMessage(chat, { text }, { quoted: msg });

    if (msg.key.fromMe) {
      return reply(
        "No puedo realizar una llamada a mi propia cuenta."
      );
    }

    const raw = cleanDeviceSuffix(
      msg.key.participant || ""
    );

    const alt = cleanDeviceSuffix(
      (msg.key as { participantAlt?: string }).participantAlt || ""
    );

    const cached = cleanDeviceSuffix(
      lidCache.get(raw) || ""
    );

    const sender = [raw, alt, cached]
      .find(jid => jid.endsWith("@s.whatsapp.net"))
      || raw;

    if (
      !sender ||
      !/@(?:s\.whatsapp\.net|lid)$/.test(sender)
    ) {
      return reply(
        "ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ No  pude  identificar  al  usuario."
      );
    }

    let instance = Reflect.get(sock, MANAGER) as Manager | undefined;

    if (!instance) {
      instance = {
        calls: createCallManager(sock),
        pending: new Set<string>()
      };

      Reflect.set(sock, MANAGER, instance);
    }

    const { calls, pending } = instance;

    if (pending.has(sender)) {
      return reply(
        "ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Ya  tienes  una  llamada  activa."
      );
    }

    pending.add(sender);

    try {
      await reply(
        "ᗜᗜ ׂ₎✨ິㅤ࣭ㅤׄㅤ Iniciando  llamada  con  `𝗧utorGPT`.\n\n" +
        "> Al aceptar, tu voz será procesada por Big Frog para generar las respuestas."
      );
    } catch (error) {
      pending.delete(sender);
      throw error;
    }

    void (async () => {
      const controller = new AbortController();

      let call: any;
      let timeout: ReturnType<typeof setTimeout> | undefined;

      try {
        call = await calls.place(sender);

        call.on("stateChange", (_from: any, to: any) => {
          if (to.status === CallStatus.Ended) {
            controller.abort();
          }
        });

        await entersState(
          call,
          CallStatus.Active,
          45000
        );

        timeout = setTimeout(
          () => controller.abort(),
          SESSION_TIME
        );

        await conversation(call, controller);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("[AGENTE]", error);
        }
      } finally {
        controller.abort();

        if (timeout) clearTimeout(timeout);

        try {
          if (call && call.status !== CallStatus.Ended) {
            await call.hangup();
          }
        } catch {
        } finally {
          pending.delete(sender);
        }
      }
    })();
  }
};
