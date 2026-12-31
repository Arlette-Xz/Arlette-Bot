import { Readable } from 'node:stream';
import { aviso, reaccionar } from '../sistema/stickers.mjs';

const MAX = 40 * 1024 * 1024;
const enProceso = new Set();

const API = 'https://bigfrog.giize.com/ytvideo';
const BIG_FROG_API_KEY = 'soymaycol<3';

const UA =
    'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36';

async function obtenerVideo(url) {
    const res = await fetch(
        `${API}?${new URLSearchParams({ url })}`,
        {
            headers: {
                Authorization: `Bearer ${BIG_FROG_API_KEY}`,
                Accept: 'application/json'
            },
            signal: AbortSignal.timeout(60000)
        }
    );

    const texto = await res.text();
    let data;

    try {
        data = JSON.parse(texto);
    } catch {
        throw new Error(
            `Big Frog HTTP ${res.status}: respuesta no es JSON`
        );
    }

    if (!res.ok || !data?.status || !data?.result?.url) {
        throw new Error(
            data?.message ||
            data?.error ||
            `Big Frog HTTP ${res.status}: sin enlace de descarga`
        );
    }

    return data.result;
}

async function abrirVideo(url) {
    const res = await fetch(
        url,
        {
            headers: {
                'User-Agent': UA,
                Accept: 'video/mp4,application/octet-stream,*/*'
            },
            signal: AbortSignal.timeout(300000)
        }
    );

    const contentType = String(
        res.headers.get('content-type') || ''
    ).toLowerCase();

    const size = Number(
        res.headers.get('content-length') || 0
    );

    let error = '';

    if (!res.ok || !res.body) {
        error = `Download HTTP ${res.status}`;
    } else if (/json|text\//.test(contentType)) {
        error = 'El servidor de descarga no devolvió MP4';
    } else if (size > MAX) {
        error = 'El video supera los 40 MB';
    }

    if (error) {
        await res.body?.cancel();
        throw new Error(error);
    }

    // Valida mientras los datos pasan directo a Baileys
    async function* revisar() {
        let total = 0;
        let inicio = Buffer.alloc(0);
        let validado = false;

        for await (const parte of res.body) {
            total += parte.length;

            if (total > MAX) {
                throw new Error('El video supera los 40 MB');
            }

            if (validado) {
                yield Buffer.from(parte);
                continue;
            }

            inicio = Buffer.concat([inicio, parte]);

            if (inicio.length < 12) continue;

            if (inicio.toString('ascii', 4, 8) !== 'ftyp') {
                throw new Error(
                    'El archivo recibido no es un MP4 válido'
                );
            }

            validado = true;
            yield inicio;
        }

        if (!validado || total < 1024) {
            throw new Error('Video vacío');
        }
    }

    return Readable.from(revisar(), { objectMode: false });
}

function esUrlYouTube(texto) {
    return /^https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(texto);
}

export default {
    name: 'play2',

    command: [
        'play2',
        'ytmp4',
        'mp4',
        'ytvideo',
        'playvideo'
    ],

    async execute(ctx) {
        const {
            sock,
            from,
            msg,
            args,
            sender
        } = ctx;

        const query =
            args.join(' ').trim();

        if (!esUrlYouTube(query)) {
            return aviso(
                ctx,
                '⚠️ 𝙀𝙨𝙘𝙧𝙞𝙗𝙚 𝙚𝙡 𝙚𝙣𝙡𝙖𝙘𝙚 𝙙𝙚𝙡 𝙫𝙞𝙙𝙚𝙤.'
            );
        }

        if (enProceso.has(sender)) {
            return aviso(
                ctx,
                '⏳ 𝙀𝙨𝙥𝙚𝙧𝙖 𝙖 𝙦𝙪𝙚 𝙩𝙚𝙧𝙢𝙞𝙣𝙚 𝙩𝙪 𝙫𝙞𝙙𝙚𝙤 𝙖𝙣𝙩𝙚𝙧𝙞𝙤𝙧.'
            );
        }

        enProceso.add(sender);

        let stream;

        try {
            // La reacción no frena la petición
            const reaccion = reaccionar(
                ctx,
                '⏳'
            )?.catch?.(() => {});

            const video = await obtenerVideo(query);
            stream = await abrirVideo(video.url);

            await sock.sendMessage(
                from,
                {
                    video: {
                        stream
                    },

                    mimetype:
                        'video/mp4',

                    fileName:
                        `${video.title || 'video'}.mp4`,

                    seconds: video.duration,

                    caption:
`╭━━━〔 🎬 𝙋𝙇𝘼𝙔𝟮 〕━━━╮
📌 𝙏𝙞́𝙩𝙪𝙡𝙤: ${video.title || 'Desconocido'}
👤 𝘾𝙖𝙣𝙖𝙡: ${video.channel || 'Desconocido'}
🎞️ 𝘾𝙖𝙡𝙞𝙙𝙖𝙙: ${video.quality || 'N/A'}
╰━━━━━━━━━━━━━━━━━━━━━━╯
> 𝙋𝙤𝙬𝙚𝙧 𝘽𝙮 𝘼𝘽𝙍𝘼𝙃𝘼𝙉-𝙈`
                },
                {
                    quoted: msg
                }
            );

            await reaccion;

            await reaccionar(
                ctx,
                '✅'
            );

        } catch (error) {
            console.error(
                '[PLAY2]',
                error?.stack ||
                error?.message ||
                error
            );

            await reaccionar(
                ctx,
                '❌'
            );

            return aviso(
                ctx,
                `❌ No se pudo obtener el video: ${String(
                    error?.message ||
                    'error desconocido'
                ).slice(0, 180)}.`
            );

        } finally {
            stream?.destroy();
            enProceso.delete(sender);
        }
    }
};
