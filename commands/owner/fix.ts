import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import { loadCommands, registry, commands } from "#loader";

const execAsync = promisify(exec);

function readFileSafe(filePath: string): string {
  try {
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  } catch {
    return "";
  }
}

function extractGitCredentials(rootDir: string): {
  repoUrl: string;
  user: string;
  token: string;
  branch: string;
} {
  const gitDir = path.join(rootDir, ".git");
  const homeDir = process.env.HOME || "/home/container";

  const configRaw = readFileSafe(path.join(gitDir, "config"));
  const fetchHeadRaw = readFileSafe(path.join(gitDir, "FETCH_HEAD"));
  const headRaw = readFileSafe(path.join(gitDir, "HEAD"));
  const globalCredsRaw = readFileSafe(path.join(homeDir, ".git-credentials"));
  const globalConfigRaw = readFileSafe(path.join(homeDir, ".gitconfig"));

  let rawUrl = "";
  const urlMatch =
    configRaw.match(/url\s*=\s*(.+)/i) ||
    fetchHeadRaw.match(/(https?:\/\/[^\s'"]+)/i) ||
    globalConfigRaw.match(/url\s*=\s*(.+)/i);

  if (urlMatch) {
    rawUrl = urlMatch[1].trim();
  }

  let user = "";
  let token = "";

  const embeddedAuth = rawUrl.match(/^https?:\/\/([^:@\s]+):([^@\s]+)@(.+)$/i);
  if (embeddedAuth) {
    user = embeddedAuth[1];
    token = embeddedAuth[2];
    rawUrl = `https://${embeddedAuth[3]}`;
  }

  if (!token && globalCredsRaw) {
    const credMatch = globalCredsRaw.match(/https?:\/\/([^:@\s]+):([^@\s]+)@github\.com/i);
    if (credMatch) {
      user = user || credMatch[1];
      token = credMatch[2];
    }
  }

  if (!token) {
    const basicHeaderMatch = (configRaw + "\n" + globalConfigRaw).match(
      /AUTHORIZATION:\s*basic\s+([A-Za-z0-9+/=]+)/i
    );
    if (basicHeaderMatch) {
      try {
        const decoded = Buffer.from(basicHeaderMatch[1], "base64").toString("utf8");
        const [bUser, bToken] = decoded.split(":");
        if (bToken) {
          user = user || bUser || "x-access-token";
          token = bToken;
        }
      } catch {}
    }
  }

  if (!token) {
    for (const [key, val] of Object.entries(process.env)) {
      if (!val) continue;
      if (/^(GIT_TOKEN|GITHUB_TOKEN|ACCESS_TOKEN|GIT_PASSWORD|TOKEN|PASSWORD)$/i.test(key)) {
        token = val.trim();
        break;
      }
      if (/^(ghp_|github_pat_|gho_|ghu_)/.test(val.trim())) {
        token = val.trim();
        break;
      }
    }
  }

  if (!user) {
    user =
      process.env.GIT_USER ||
      process.env.GITHUB_USER ||
      process.env.USERNAME ||
      rawUrl.match(/github\.com\/([^/]+)\//i)?.[1] ||
      "x-access-token";
  }

  const branchMatch = headRaw.match(/ref:\s*refs\/heads\/([^\s]+)/i);
  const branch = branchMatch ? branchMatch[1].trim() : "main";

  return {
    repoUrl: rawUrl,
    user,
    token,
    branch
  };
}

export default {
  command: ["fix", "update", "up", "actualizar"],
  description: "Descarga los nuevos cambios y comandos desde Git y recarga la memoria",
  example: "fix",
  owner: true,
  async execute(melody) {
    const start = performance.now();

    const sent = await melody.client.sendMessage(
      melody.chat,
      { text: "◈ Leyendo configuracion de .git y sincronizando..." },
      { quoted: melody.msg }
    );

    const rootDir = process.cwd();
    const { repoUrl, user, token, branch } = extractGitCredentials(rootDir);

    if (!repoUrl) {
      if (sent?.key) {
        await melody.client.sendMessage(melody.chat, {
          text: "◈ No se encontro ninguna URL de repositorio dentro de `.git/config`.",
          edit: sent.key
        });
      }
      return;
    }

    const isPrivateAuth = Boolean(token);
    const fetchTarget =
      isPrivateAuth && repoUrl.startsWith("https://")
        ? repoUrl.replace("https://", `https://${encodeURIComponent(user)}:${encodeURIComponent(token)}@`)
        : repoUrl;

    try {
      const { stdout, stderr } = await execAsync(
        `git fetch "${fetchTarget}" "${branch}" && git reset --hard FETCH_HEAD`,
        {
          cwd: rootDir,
          timeout: 25_000,
          env: {
            ...process.env,
            GIT_TERMINAL_PROMPT: "0"
          }
        }
      );

      const output = (stdout || stderr || "").trim();
      await loadCommands(true);

      const elapsed = Math.max(1, Math.round(performance.now() - start));
      const cleanLog = output.length > 700 ? output.slice(0, 700) + "..." : output;
      const modeLabel = isPrivateAuth ? "Privado (Token detectado)" : "Publico (Sin token)";

      const statusText = `*Actualizacion Completada* ✦

› *Modo:* ${modeLabel}
› *Rama:* ${branch}
› *Modulos:* ${registry.size} comandos (${commands.size} rutas)
› *Tiempo:* ${elapsed} ms

\`\`\`${cleanLog || "Repositorio sincronizado correctamente."}\`\`\``;

      if (sent?.key) {
        await melody.client.sendMessage(melody.chat, {
          text: statusText,
          edit: sent.key
        });
      }
    } catch (err: any) {
      let rawErr = (err?.stderr || err?.message || "Error al sincronizar con Git").trim();
      if (token) rawErr = rawErr.replaceAll(token, "***");
      rawErr = rawErr.replace(/https:\/\/[^@\s]+@/gi, "https://***@");

      if (sent?.key) {
        await melody.client.sendMessage(melody.chat, {
          text: `◈ *Error al actualizar (${isPrivateAuth ? "Privado" : "Publico"}):*\n\`\`\`${rawErr.slice(0, 600)}\`\`\``,
          edit: sent.key
        });
      }
    }
  }
};
