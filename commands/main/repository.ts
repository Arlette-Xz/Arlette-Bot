const CONTEXT_INFO = {
  forwardingScore: 1,
  isForwarded: true,
  forwardedNewsletterMessageInfo: {
    newsletterJid: "120363403176894973@newsletter",
    newsletterName: "✰ Midnight - Official Channel",
    serverMessageId: -1
  }
};

let cachedImageBuffer: Buffer | null = null;
let cachedImageUrl = "";
let imageFetchPromise: Promise<Buffer | null> | null = null;

function getBannerBuffer(url: string): Promise<Buffer | null> {
  if (!url) return Promise.resolve(null);
  if (cachedImageBuffer && cachedImageUrl === url) return Promise.resolve(cachedImageBuffer);
  if (imageFetchPromise) return imageFetchPromise;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  imageFetchPromise = fetch(url, { signal: controller.signal })
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((ab) => {
      if (!ab) return null;
      const buf = Buffer.from(ab);
      cachedImageBuffer = buf;
      cachedImageUrl = url;
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      clearTimeout(timeout);
      imageFetchPromise = null;
    });

  return imageFetchPromise;
}

export default {
  command: ["repository"],
  example: "sc",
  execute(melody: any) {
    const { client: sock, chat, msg, settings } = melody;

    const s = settings as Record<string, any>;
    const botName = s?.name || "Arlette-Bot";
    const devName = s?.dev || "Melody";
    const repoUrl = "https://github.com/Arlette-Xz/Arlette-Bot";
    const repoImage = "https://cdn.ryuzei.xyz/files/kwqpbnun.jpeg";

    const caption = (
      `> 𝗥𝗲𝗽𝗼𝘀𝗶𝘁𝗼𝗿𝗶𝗼  𝗢𝗳𝗶𝗰𝗶𝗮𝗹  𝗱𝗲  *${botName}* !!\n` +
      `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗔quí\`  tienes  el  enlace  al  repositorio  oficial  de  *${botName}*  para  que  puedas  verlo  y  usarlo.\n` +
      `> 𝗦𝗶  𝘁𝗲  𝗴𝘂𝘀𝘁𝗼́  𝗲𝗹  𝗰𝗼́𝗱𝗶𝗴𝗼, \`𝗗𝗲́𝗷𝗮𝗻𝗼𝘀  𝘂𝗻𝗮  𝗲𝘀𝘁𝗿𝗲𝗹𝗹𝗶𝘁𝗮\`\n` +
      `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗧u apoyo\`  nos  ayuda  a  seguir  motivándonos  y  trayendo  nuevas  actualizaciones  al  proyecto.\n` +
      `> 𝗖𝘂𝗮𝗹𝗾𝘂𝗶𝗲𝗿  𝗱𝘂𝗱𝗮  𝗼  𝘀𝘂𝗴𝗲𝗿𝗲𝗻𝗰𝗶𝗮  𝗲𝘀  𝗯𝗶𝗲𝗻𝘃𝗲𝗻𝗶𝗱𝗮\n` +
      `> 𝗣𝗿𝗼𝘆𝗲𝗰𝘁𝗼  *${botName}*  𝗵𝗲𝗰𝗵𝗼  𝗽𝗼𝗿  *${devName}*\n` +
      `> ${repoUrl}`
    ).trimEnd();

    const sendRepo = (imgBuffer: Buffer | null) => {
      if (!imgBuffer) {
        void sock.sendMessage(chat, { text: caption, contextInfo: CONTEXT_INFO }, { quoted: msg }).catch(() => null);
        return;
      }

      const fntak = {
        key: {
          fromMe: false,
          participant: "0@s.whatsapp.net",
          ...(chat ? { remoteJid: chat } : {})
        },
        message: {
          locationMessage: {
            name: `${botName} - Repository`,
            jpegThumbnail: imgBuffer
          }
        }
      };

      void sock
        .sendMessage(chat, { image: imgBuffer, caption, contextInfo: CONTEXT_INFO }, { quoted: fntak })
        .catch(() =>
          sock
            .sendMessage(chat, { image: imgBuffer, caption, contextInfo: CONTEXT_INFO }, { quoted: msg })
            .catch(() => sock.sendMessage(chat, { text: caption, contextInfo: CONTEXT_INFO }, { quoted: msg }))
        );
    };

    if (cachedImageBuffer && cachedImageUrl === repoImage) {
      sendRepo(cachedImageBuffer);
    } else if (repoImage) {
      void getBannerBuffer(repoImage).then(sendRepo);
    } else {
      sendRepo(null);
    }
  }
};
