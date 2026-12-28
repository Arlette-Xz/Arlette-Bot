let cachedImageBuffer: Buffer | null = null;
let cachedImageUrl = "";

async function getBannerBuffer(url: string): Promise<Buffer | null> {
  if (!url) return null;
  if (cachedImageBuffer && cachedImageUrl === url) return cachedImageBuffer;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    cachedImageBuffer = buf;
    cachedImageUrl = url;
    return buf;
  } catch {
    return null;
  }
}

export default {
  command: ["sc", "repository", "script"],
  description: "Muestra el enlace al repositorio oficial del bot en GitHub.",
  example: "sc",
  async execute(melody: any) {
    const { client: sock, chat, msg, settings } = melody;

    const s = settings as Record<string, any>;
    const botName = s?.name || "Arlette-Bot";
    const botAvatar = s?.banner || "";
    const devName = s?.dev || "Melody";
    const repoUrl = "https://github.com/Arlette-Xz/Arlette-Bot";

    const caption = (
      `> 𝗥𝗲𝗽𝗼𝘀𝗶𝘁𝗼𝗿𝗶𝗼  𝗢𝗳𝗶𝗰𝗶𝗮𝗹  𝗱𝗲  *${botName}* !!\n` +
      `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗔quí\`  tienes  el  enlace  al  repositorio  oficial  de  *${botName}*.\n` +
      `> 𝗦𝗶  𝘁𝗲  𝗴𝘂𝘀𝘁𝗼́  𝗲𝗹  𝗰𝗼́𝗱𝗶𝗴𝗼, \`𝗗𝗲́𝗷𝗮𝗻𝗼𝘀  𝘂𝗻𝗮  𝗲𝘀𝘁𝗿𝗲𝗹𝗹𝗶𝘁𝗮\`\n` +
      `ㅤㅤׄㅤㅤׅㅤㅤ๑ ㅤㅤׄㅤㅤ \`𝗧u apoyo\`  nos  ayuda  a  seguir  motivándonos  con  el  proyecto.\n` +
      `> ${repoUrl}`
    ).trimEnd();

    const contextInfo = {
      forwardingScore: 1,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363403176894973@newsletter",
        newsletterName: "✰ Midnight - Official Channel",
        serverMessageId: -1
      }
    };

    if (botAvatar) {
      const imgBuffer = await getBannerBuffer(botAvatar);
      if (imgBuffer) {
        return sock
          .sendMessage(
            chat,
            {
              product: {
                productImage: imgBuffer,
                productId: "777",
                title: `${botName} - Repository`,
                description: caption,
                currencyCode: "USD",
                priceAmount1000: 7770,
                retailerId: devName,
                productImageCount: 1
              },
              body: caption,
              businessOwnerJid: "0@s.whatsapp.net",
              contextInfo
            },
            { quoted: msg }
          )
          .catch(() =>
            sock
              .sendMessage(chat, { image: imgBuffer, caption, contextInfo }, { quoted: msg })
              .catch(() =>
                sock.sendMessage(chat, { text: caption, contextInfo }, { quoted: msg })
              )
          );
      }
    }

    return sock.sendMessage(chat, { text: caption, contextInfo }, { quoted: msg });
  }
};
