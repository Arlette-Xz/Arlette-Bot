<div align="center">

# 🎀 Arlette-Bot `v2.0` 🎀

*Bot de WhatsApp ligero, rápido y con temática de Anya Forger (Spy x Family).*

<br />

<img src="https://cdn.galaxywa.xyz/files/6tpr6vzy.jpeg" alt="Arlette-Bot Banner" width="320" style="border-radius: 20px;" />

<br /><br />

![Version](https://img.shields.io/badge/Version-2.0.0-ff69b4?style=for-the-badge&labelColor=24292e)
![TypeScript](https://img.shields.io/badge/TypeScript-100%25_ESM-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Baileys](https://img.shields.io/badge/Baileys-WhatsApp_API-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22+-5FA04E?style=for-the-badge&logo=node.js&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL_Mode-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

</div>

---

## ʚ 🍓 Información Importante ɞ

**`Arlette-Bot v2.0`** es un bot de WhatsApp multipropósito **desarrollado 100% desde cero** (sin bases externas) en **TypeScript (ESM)** y potenciado por la librería **@whiskeysockets/Baileys**, con temática de **Anya Forger**.

Está diseñado para ofrecer un rendimiento fluido, estable y sin cuellos de botella tanto en servidores **Node.js** como en **Termux**, priorizando el uso de APIs nativas para reducir dependencias innecesarias y mantener el consumo de memoria RAM al mínimo.

> *Este proyecto **NO** está afiliado a WhatsApp ni a WhatsApp LLC.*

## Licencia
Licencia personalizada: uso y modificación permitidos, **venta prohibida**, **crédito obligatorio** a Arlette-Xz. Ver [LICENSE](./LICENSE).

---

## ʚ 🩰 Características Principales ɞ

| Característica | Descripción |
| :--- | :--- |
| 🎀 **100% TypeScript & Desde Cero** | Arquitectura propia en módulos ES (`ESM`) con tipado estricto y conexión directa mediante la API de Baileys. |
| 🍰 **Motor Rápido y Nativo** | Reemplazo de librerías pesadas por utilidades nativas de Node.js (`fetch`, `spawn`, `node:sqlite`). |
| 🦢 **Base de Datos Optimizada** | SQLite en modo **WAL** con transacciones por lotes y caché en RAM para sesiones (`auth`), usuarios y grupos. |
| 🪞 **Hot-Reload & Git Sync** | Carga y actualización dinámica de módulos en caliente sin necesidad de reiniciar el servidor. |
| 💌 **Tipado Global Limpio** | Inyección nativa de `settings` y `Context` global mediante `global.d.ts`, evitando imports repetitivos en cada comando. |
| 🌸 **Descargas Directas** | Soporte optimizado para audio y video (YouTube, TikTok) con conversión vía FFmpeg (`spawn`) sin archivos temporales. |
| 🌷 **Consola Estilizada** | Banner de Anya, filtros de ruido de sesión y logs personalizados con paleta rosa y blanca mediante ANSI estándar. |
| 🍬 **Economía Propia** | Sistema interactivo basado en **Sweets** como moneda principal del bot. |

<details>
 <summary><b>ʚ 🎀 Ver lista de funciones ɞ</b></summary>

> *Bot en desarrollo constante; si presenta alguna falla, repórtala para darle una solución óptima.*

- [x] Interacción con voz y texto
- [x] Configuración avanzada de grupos
- [x] Antidelete, antilink, antispam, etc.
- [x] Bienvenida personalizada
- [x] Juegos (tictactoe, mate, etc.)
- [x] Chatbot (autoresponder)
- [x] Crear stickers de imagen/video/gif/url
- [x] Sub-Bots (Jadibot)
- [x] Buscador Google
- [x] Sistema de economía (**Sweets**) y RPG
- [x] Menú interactivo coquet con saludo dinámico y filtro por categorías
- [x] Descarga de música y video (YouTube, TikTok)
- [ ] Nuevas extensiones próximamente

</details>

---

## ʚ 🌷 Diseño del Menú ɞ

- **Estética Coquet:** Menú interactivo con tipografía **Sans** y decoración delicada acorde a la temática.
- **Saludo Dinámico:** Se adapta automáticamente según la hora del día (`Buenos días` / `Buenas tardes` / `Buenas noches`).
- **Tarjeta de Información:** Muestra Owner, Prefijo activo, Comandos totales, Usuarios registrados, Moneda (`Sweets`), Versión (`v2.0`) y Fecha.
- **Lectura Limpia:** Separador **`Ver más`** integrado para mantener el chat ordenado.
- **Categorías Modulares:** Organización clara (`PRINCIPAL`, `DOWNLOAD`, `TOOLS`, etc.) con vista completa y filtro individual por categoría.

---

## ʚ 📥 Herramientas Necesarias ɞ

<p align="center">
  <a href="https://www.mediafire.com/file/llugt4zgj7g3n3u/com.termux_1020.apk/file">
    <img src="https://img.shields.io/badge/Descargar-Termux-26C6DA?style=for-the-badge&logo=android&logoColor=white" alt="Download Termux">
  </a>
  <a href="https://www.mediafire.com/file/bp2l6cci2p30hjv/Cloud+Shell_1.apk/file">
    <img src="https://img.shields.io/badge/Descargar-Cloud%20Shell-FF7043?style=for-the-badge&logo=google-cloud&logoColor=white" alt="Download Cloud Shell">
  </a>
</p>

## ʚ 💻 Instalación en Termux ɞ

> *Ejecuta los siguientes comandos paso a paso:*

```bash
termux-setup-storage
```
```bash
apt update && apt upgrade && pkg install -y git nodejs-lts ffmpeg imagemagick yarn
```
```bash
git clone https://github.com/Arlette-Xz/Arlette-Bot.git && cd Arlette-Bot
```
```bash
npm install
```
```bash
npm start
```

> *Si aparece `(Y/I/N/O/D/Z) [default=N] ?` escribe **`y`** y presiona **ENTER** para continuar.*

### En caso de detenerse
> *Si Termux se cierra, se va el internet o reinicias tu celular, ejecuta:*
```bash
cd && cd Arlette-Bot && npm start
```

### Volver a vincular la sesión (Nuevo QR / Código)
> *La sesión se almacena en SQLite dentro de `database/auth.db`. Detén el bot con `Ctrl + C` y ejecuta el siguiente comando para borrar **únicamente** la sesión sin afectar el resto de tu base de datos:*
```bash
cd && cd Arlette-Bot && rm -f database/auth.db database/auth.db-wal database/auth.db-shm && npm start
```

> ⚠️ **Importante:** No borres toda la carpeta `database/`, ya que ahí se guardan también los datos del bot.

---

## ʚ ☁️ Instalación en Cloud Shell / PC / VPS ɞ

Asegúrate de tener instalados **Git**, **Node.js 22+** y **FFmpeg**.

```bash
git clone https://github.com/Arlette-Xz/Arlette-Bot.git && cd Arlette-Bot
```
```bash
npm install
```
```bash
npm start
```

### Subbots

Usa `.code` para vincular tu propio número como subbot; si WhatsApp oculta el número con un LID, agrega manualmente el número internacional, por ejemplo `.code 521234567890`. El código de vinculación se envía por privado. `.bots` muestra los bots y su estado, y `.setprimary <número|principal>` (administradores del grupo) elige cuál responde en ese grupo. Si un grupo no tiene primario configurado, se elige aleatoriamente entre los bots conectados que recibieron el mensaje; si el elegido no lo recibió o se desconecta, se elige otro.

Las sesiones de los subbots se guardan por separado en `database/<número>/auth.db`; el catálogo y la selección por grupo se guardan en `database/subbots.db`. No compartas ni borres esos archivos si quieres conservar las sesiones.

---

## ʚ 💬 Comunidad y Canales Oficiales ɞ

¿Tienes dudas, sugerencias o quieres enterarte de las novedades? ¡Únete a nuestra comunidad oficial! 💫

<p align="center">
  <a href="https://whatsapp.com/channel/0029VbBj5it3LdQMIxu7zP1l">
    <img src="https://img.shields.io/badge/UNIRSE_AL_CANAL_OFICIAL-WHATSAPP-ff69b4?style=for-the-badge&logo=whatsapp&logoColor=white&labelColor=24292e" alt="Canal Oficial" width="320" />
  </a>
  <br /><br />
  <a href="https://chat.whatsapp.com/FEQjjo4KG7tIqKFsMOP8Ls?s=cl&p=a&iam=2">
    <img src="https://img.shields.io/badge/UNIRSE_AL_GRUPO_OFICIAL-WHATSAPP-25D366?style=for-the-badge&logo=whatsapp&logoColor=white&labelColor=24292e" alt="Grupo Oficial" width="320" />
  </a>
</p>

---

## ʚ 🌷 Desarrolladora Principal ɞ

<div align="center">

<a href="https://github.com/Arlette-Xz">
  <img src="https://github.com/Arlette-Xz.png" width="120" height="120" alt="Arlette-Xz" style="border-radius: 50%;" />
  <br />
  <strong>Arlette-Xz 🎀</strong>
</a>

</div>

---

## ʚ 🤝 Agradecimientos y Colaboradores ɞ

Un agradecimiento especial a todas las personas que han contribuido con ideas, código y apoyo para hacer posible **Arlette-Bot v2.0**:

<div align="center">

<a href="https://github.com/Dylan1-5">
  <img src="https://github.com/Dylan1-5.png" width="100" alt="Dylan1-5" />
</a>
<a href="https://github.com/lyx1884">
  <img src="https://github.com/lyx1884.png" width="100" alt="lyx1884" />
</a>
<a href="https://github.com/Ryuzei-Ts">
  <img src="https://github.com/Ryuzei-Ts.png" width="100" alt="Ryuzei-Ts" />
</a>
<a href="https://github.com/Stephany-Rs">
  <img src="https://github.com/Stephany-Rs.png" width="100" alt="Stephany-Rs" />
</a>
<a href="https://github.com/Legna-chan">
  <img src="https://github.com/Legna-chan.png" width="100" alt="Legna-chan" />
</a>

</div>
