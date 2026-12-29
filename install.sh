#!/usr/bin/env bash
set -euo pipefail

PINK='\033[1;95m'
SOFT_PINK='\033[0;35m'
WHITE='\033[0;37m'
BOLD_WHITE='\033[1;97m'
ERR_PINK='\033[1;91m'
RESET='\033[0m'

REPO_URL="https://github.com/Arlette-Xz/Arlette-Bot.git"
BOT_DIR="Arlette-Bot"

show_banner() {
  clear
  echo -e ""
  echo -e "${PINK}⠀⠀⠀⠀⠀⠀⠀⢪⣾⣣⢏⢶⣿⢡⣿⣿⣿⣿⣿⣿⣿⣿⣷⠹⣿⣿⣿⣿⣷⠀⠀${RESET}"
  echo -e "${PINK}⠀⠀⠀⠀⠀⠀⢰⡿⠿⢁⠎⣾⡇⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣧⢿⣿⣿⣿⠃⠀⠀${RESET}"
  echo -e "${PINK}⠀⠀⠀⠀⠀⣼⣰⣶⢆⣮⢸⣿⠇⠿⣿⣿⣿⣿⡟⣿⣿⣿⣿⣿⢸⣿⣭⢹⠀⠇⠀${RESET}"
  echo -e "${PINK}⠀⠀⠀⠀⢸⡇⣿⡟⣼⠏⡘⡏⣤⠀⣿⣿⡟⣿⡇⢿⣿⢸⠟⢻⡏⢁⢿⡯⠀⠇⠀${RESET}"
  echo -e "${PINK}⠀⠀⠀⣴⣼⡇⣿⣇⢣⠊⣠⠀⠈⠀⢿⣿⡇⢹⡇⡜⢿⡈⠖⣾⡇⣾⣮⣥⡄⠀⠄⠀${RESET}"
  echo -e "${PINK}⠀⠀⣸⣿⢿⡇⣿⠰⠃⡞⠙⠀⢸⢸⣎⠻⣇⢳⡍⢁⠀⠁⠀⢿⡇⣿⣿⣿⢃⣄⠀⣰${RESET}"
  echo -e "${PINK}⠀⢰⣿⣿⢸⡇⣿⠸⢰⡇⠀⠀⣸⣿⣿⣷⣾⣾⡴⠛⠁⠀⣆⠈⡇⣿⡿⢣⣿⢣⡆⣿${RESET}"
  echo -e "${PINK}⠀⣼⣿⣿⡏⢿⢹⢸⣦⡻⠶⢾⣿⣿⣿⣿⣿⣿⡇⠘⠁⢠⣿⠐⢸⡟⣱⡿⣡⣿⡇⣿${RESET}"
  echo -e "${PINK}⠀⣿⣿⣿⣿⡌⡎⢰⡟⢿⣿⣯⣿⠛⠿⢿⣿⣟⢿⣾⣶⣿⠇⠀⢋⣾⢋⣴⣿⣿⢿⣿${RESET}"
  echo -e "${PINK}⠀⢹⣿⣿⣿⣿⣌⠈⠿⣿⣿⣿⡇⣾⣿⡆⣿⣿⣷⣶⣦⣐⢃⡴⢋⣵⣿⣿⣿⣿⢸${RESET}"
  echo -e "${PINK}⠀⠘⣿⣿⣿⣿⣿⣆⠀⠈⡛⢿⣙⠿⣿⡇⣿⣿⣿⣿⡿⡡⣪⣶⣿⣿⣿⣿⣿⡇⡾${RESET}"
  echo -e "${PINK}⠀⠀⠘⣿⣿⣿⣿⣿⡀⢀⣓⡑⢦⢉⣛⣛⣛⣛⣛⡛⢁⣾⣿⣿⣿⣿⣿⣿⣿⠱⠑${RESET}"
  echo -e "${PINK}⠀⠀⠀⠈⢿⣿⣿⢏⣶⣭⣛⠿⠎⠨⠟⢫⣭⣭⠻⢱⣿⣿⣿⣿⣿⣿⣿⡿⠁⢀⣴${RESET}"
  echo -e "${PINK}⠀⠀⠀⠀⠀⠙⠟⣼⣯⣝⠿⡷⠠⠀⢡⣴⣮⣝⡓⢸⣿⣿⣿⣿⣿⠿⠋⠀⣴⡿⢋${RESET}"
  echo -e ""
  echo -e "${BOLD_WHITE}  Arlette-Bot v2.0 ${SOFT_PINK}— Instalador Oficial${RESET}"
  echo -e ""
}

log_info() { echo -e "${PINK}[✦]${RESET} ${WHITE}$1${RESET}"; }
log_ok()   { echo -e "${SOFT_PINK}[✓]${RESET} ${BOLD_WHITE}$1${RESET}"; }
log_warn() { echo -e "${PINK}[!]${RESET} ${SOFT_PINK}$1${RESET}"; }
log_err()  { echo -e "${ERR_PINK}[×]${RESET} ${WHITE}$1${RESET}"; }

trap 'echo ""; log_warn "Instalación cancelada por el usuario."; exit 130' INT TERM

IS_TERMUX=false
if [[ -n "${TERMUX_VERSION:-}" ]] || [[ -d "/data/data/com.termux/files/usr" ]]; then
  IS_TERMUX=true
fi

show_banner

if $IS_TERMUX; then
  log_info "Entorno detectado: Termux"
  log_info "Configurando acceso al almacenamiento..."
  termux-setup-storage || log_warn "No se pudo solicitar almacenamiento (puedes omitir si ya lo diste)."

  log_info "Actualizando paquetes e instalando dependencias (git, nodejs-lts, ffmpeg, imagemagick, yarn)..."
  apt update -y && apt upgrade -y
  pkg install -y git nodejs-lts ffmpeg imagemagick yarn
  log_ok "Paquetes del sistema listos."
else
  log_info "Entorno detectado: PC / VPS / Cloud Shell"
  MISSING=()
  for cmd in git node npm ffmpeg; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
      MISSING+=("$cmd")
    fi
  done

  if (( ${#MISSING[@]} > 0 )); then
    log_err "Faltan dependencias requeridas: ${MISSING[*]}"
    log_warn "Instálalas antes de continuar (Node.js 22+, Git y FFmpeg)."
    exit 1
  fi
  log_ok "Dependencias verificadas (git, node, npm, ffmpeg)."
fi

NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
if [[ "$NODE_VER" -lt 22 ]]; then
  log_warn "Se detectó Node.js v${NODE_VER}. Se requiere Node.js >=22.0.0."
else
  log_ok "Node.js v$(node -v | sed 's/v//') compatible."
fi

cd "$HOME"
if [[ -d "$BOT_DIR" ]]; then
  log_warn "La carpeta ~/$BOT_DIR ya existe."
  read -r -p "$(echo -e "${PINK}[?]${RESET} ${WHITE}¿Deseas actualizarla con git pull? (s/n): ${RESET}")" UPDATE_CHOICE
  if [[ "$UPDATE_CHOICE" =~ ^[sSyY]$ ]]; then
    cd "$BOT_DIR"
    git pull || log_warn "No se pudo hacer git pull; continuando con los archivos actuales."
    log_ok "Repositorio actualizado."
  else
    cd "$BOT_DIR"
    log_info "Usando la carpeta existente sin sobrescribir."
  fi
else
  log_info "Clonando Arlette-Bot desde GitHub..."
  git clone "$REPO_URL" "$BOT_DIR"
  cd "$BOT_DIR"
  log_ok "Repositorio clonado en ~/$BOT_DIR."
fi

log_info "Instalando dependencias de Node.js (npm install --no-bin-links)..."
if npm install --no-bin-links; then
  log_ok "Dependencias instaladas correctamente."
else
  log_err "Hubo un error al ejecutar npm install --no-bin-links."
  exit 1
fi

echo -e ""
log_ok "Instalación de Arlette-Bot v2.0 completada."
echo -e ""
log_info "Comandos útiles:"
echo -e "  ${SOFT_PINK}•${RESET} ${WHITE}Iniciar el bot:${RESET}       ${BOLD_WHITE}cd ~/$BOT_DIR && npm start${RESET}"
echo -e "  ${SOFT_PINK}•${RESET} ${WHITE}Nueva sesión (QR):${RESET}    ${BOLD_WHITE}cd ~/$BOT_DIR && rm -f database/auth.db database/auth.db-wal database/auth.db-shm && npm start${RESET}"
echo -e ""

read -r -p "$(echo -e "${PINK}[?]${RESET} ${WHITE}¿Deseas iniciar Arlette-Bot ahora? (s/n): ${RESET}")" START_NOW
if [[ "$START_NOW" =~ ^[sSyY]$ ]]; then
  clear
  log_info "Arrancando motor (node --expose-gc --import tsx index.ts)..."
  npm start
else
  log_ok "¡Listo! Ejecuta 'cd ~/$BOT_DIR && npm start' cuando quieras iniciarlo."
fi
