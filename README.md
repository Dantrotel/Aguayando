<div align="center">

# 🎵 Bot de Música para Discord

**Reproduce YouTube en tus canales de voz, con cola por servidor, panel de botones, playlists, favoritos, radio infinita, modo DJ con cruces de mezcla y reanudación tras reinicios.**

![Node.js](https://img.shields.io/badge/node-%E2%89%A5%2022.12-339933?logo=node.js&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?logo=discord&logoColor=white)
![yt-dlp](https://img.shields.io/badge/backend-yt--dlp-FF0000?logo=youtube&logoColor=white)
![ESLint](https://img.shields.io/badge/lint-ESLint-4B32C3?logo=eslint&logoColor=white)
![Prettier](https://img.shields.io/badge/format-Prettier-F7B93E?logo=prettier&logoColor=black)

[Características](#-características) ·
[Instalación](#-instalación) ·
[Configuración](#-configuración) ·
[Comandos](#-comandos) ·
[Arquitectura](#-arquitectura) ·
[Desarrollo](#-desarrollo) ·
[Problemas frecuentes](#-problemas-frecuentes) ·
[Estado](#-estado-y-limitaciones-conocidas)

</div>

---

## ✨ Características

- 🎶 **Reproducción desde YouTube** por nombre o URL, con **autocompletado** y soporte de **playlists** (hasta 50 pistas por petición).
- 📋 **Cola por servidor**: saltar, mezclar, quitar, repetir pista o cola, insertar «a continuación» y saltar a una posición.
- 🎛️ **Panel con botones** (anterior · pausa · siguiente · repetir · mezclar · parar) que se actualiza solo.
- 🔎 **Selector de resultados**: `/play` con texto ofrece los mejores resultados en un menú (las URLs van directas).
- 📃 **`/queue` paginado** con botones, para colas largas.
- 🖼️ **Carátulas** en el panel y en `/nowplaying`, con mención real de quien pidió la canción.
- 🎚️ **Rol DJ opcional** (`/settings dj`): con rol configurado y 2+ oyentes, `stop`, `skip`, `volume`, `clear` y `loop` son solo de DJ.
- 📈 **`/status`** con latencia, uptime, servidores, cola y versiones.
- 💾 **Persistencia**: ajustes, historial, playlists y favoritos en disco; la cola y la **posición** sobreviven a un reinicio (reanudación automática).
- 📻 **Autoplay (radio infinita)**: al acabar la cola, encola canciones relacionadas. Desactivado por defecto.
- 🎧 **Modo DJ** (`/djmode`): sesión infinita personalizada que mezcla tus favoritos, playlists e historial con descubrimientos de YouTube en bloques de 6, y **rellena la cola antes de que se agote**. Manda sobre el autoplay; sin locución ni comentarios.
- 🫧 **Cruces de DJ**: en el modo DJ, cada canción **se solapa** con la siguiente (cruce de 6 s con estilo `crossfade`, `bass` o `echo`) y la entrante se **empareja en BPM** con la saliente (se analiza el BPM y se ajusta el tempo automáticamente). Si no hay BPM fiable, la pista acaba en corte seco. Configurable por `.env` (`TRANSITIONS`, `TRANSITION_FADE_MS`…).
- 🔊 **Volumen** de 0 a 200 %.
- 🛡️ **Robusto**: reintentos ante los 403 intermitentes de YouTube, reconexión de voz, desconexión automática por inactividad o canal vacío, candado de instancia única y apagado ordenado.
- 🔐 **Voz con cifrado E2EE (DAVE)**, obligatorio en Discord desde marzo de 2026.
- ⚡ **Audio eficiente**: Opus directo, sin transcodificar, en el caso común.

## 📋 Requisitos

| Requisito | Versión | Notas |
|---|---|---|
| [Node.js](https://nodejs.org/) | **≥ 22.12** | Lo exige `@discordjs/voice` 0.19 |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | reciente | En el `PATH`. Manténlo actualizado |
| [FFmpeg](https://ffmpeg.org/) | cualquiera reciente | En el `PATH`. Solo para volumen, seek y formatos no-Opus |
| Aplicación de Discord | — | Con un bot y su token |

```bash
node --version      # v22.12 o superior
yt-dlp --version
ffmpeg -version
```

> En Windows: `winget install yt-dlp.yt-dlp` y `winget install Gyan.FFmpeg`. Después **cierra y reabre la terminal**.

## 🚀 Instalación

### 1. Crea el bot en Discord
1. Ve a <https://discord.com/developers/applications> → **New Application**.
2. En **Bot**, crea el bot y copia el **Token**.
3. En **OAuth2 → URL Generator** marca los scopes `bot` y `applications.commands`, y los permisos **Connect**, **Speak**, **View Channels**, **Send Messages** y **Use Slash Commands**.
4. Abre la URL generada e invita el bot a tu servidor.
5. En **General Information** copia el **Application ID**.

### 2. Instala y configura
```bash
git clone <url-del-repositorio>
cd <carpeta>
npm install
```

Crea el archivo `.env` a partir de la plantilla:

```bash
cp .env.example .env          # Linux / macOS
copy .env.example .env        # Windows (cmd)
```

Edítalo con tus datos:

```env
DISCORD_TOKEN=tu_token
CLIENT_ID=id_de_tu_aplicacion
```

### 3. Registra los comandos y arranca
```bash
npm run deploy     # registra los slash commands (la primera vez y al cambiarlos)
npm start          # arranca el bot
```

Verás algo así:

```
[INFO] Comandos cargados: autoplay, clear, fav, history, loop, ...
[INFO] Bot conectado como MiBot#1234
```

Para **detenerlo**, usa `Ctrl+C`: ejecuta el apagado ordenado y guarda la cola para poder reanudarla.

## 🔧 Configuración

Todo se configura con variables de entorno en `.env`. Solo las dos primeras son obligatorias.

| Variable | Descripción | Defecto |
|---|---|---|
| `DISCORD_TOKEN` | Token del bot **(secreto)** | — |
| `CLIENT_ID` | Application ID | — |
| `DEBUG` | Logs de depuración | `false` |
| `MAX_QUEUE_SIZE` | Máximo de canciones en espera por servidor | `100` |
| `MAX_SONG_DURATION` | Duración máxima por canción en segundos (`0` = sin límite) | `0` |
| `PLAY_COOLDOWN_MS` | Espera entre usos de `/play` por usuario (ms) | `3000` |
| `PREFETCH` | Precargar la siguiente pista (reduce el silencio entre canciones) | `true` |
| `AUTO_RESUME` | Reanudar la cola al arrancar si hay alguien en el canal | `true` |
| `RESUME_MAX_AGE_H` | Antigüedad máxima (horas) para reanudar una cola | `24` |
| `DATA_DIR` | Carpeta de datos persistentes | `.data` |
| `YTDLP_COOKIES` | Ruta a un `cookies.txt` para yt-dlp | — |
| `YTDLP_PROXY` | Proxy para yt-dlp (p. ej. `socks5://127.0.0.1:1080`) | — |
| `TRANSITIONS` | Cruces de DJ en el modo DJ (`false` = corte seco) | `true` |
| `TRANSITION_FADE_MS` | Duración del cruce en ms (1000–15000) | `6000` |
| `TRANSITION_LEAD_MS` | Margen para abrir la entrante antes, en ms (500–10000) | `3000` |
| `TRANSITION_STYLE` | `auto` (rota), `crossfade`, `bass` o `echo` | `auto` |
| `BPM_DETECT_SECONDS` | Segundos de audio analizados por canción para el BPM (5–30) | `15` |

> 💡 Las **cookies** y el **proxy** solo hacen falta si YouTube bloquea tu IP (típico en servidores).

## 🎮 Comandos

> Tienes que estar **en un canal de voz** para usar los comandos.

### Reproducción
| Comando | Descripción |
|---|---|
| `/play <canción>` | Reproduce o encola una canción o playlist (nombre o URL, con autocompletado) |
| `/playnext <canción>` | Inserta una canción justo después de la actual |
| `/skip` | Salta la actual (sin votación: salta directo) |
| `/skipto <posición>` | Salta a una posición de la cola (1 reinicia la actual) |
| `/pause` · `/resume` | Pausa y reanuda |
| `/stop` | Detiene la música y desconecta el bot |

### Cola
| Comando | Descripción |
|---|---|
| `/queue` | Muestra la cola |
| `/nowplaying` | Canción actual con duración, tiempo transcurrido y volumen |
| `/remove <posición>` | Quita una canción de la cola |
| `/clear` | Vacía la cola (deja la canción actual) |
| `/shuffle` | Mezcla la cola |
| `/loop <off\|track\|queue>` | Repite la pista o toda la cola |
| `/history` | Últimas 15 canciones reproducidas |

### Audio
| Comando | Descripción |
|---|---|
| `/volume <0-200>` | Ajusta el volumen (reabre la pista en el mismo punto; hay un corte breve) |
| `/autoplay <on\|off>` | Radio infinita: encola relacionadas al terminar la cola |
| `/djmode <on\|off>` | Sesión DJ: música infinita personalizada desde tus favoritos, playlists e historial (rellena sola; tiene prioridad sobre el autoplay) |

### Biblioteca (personal, por usuario)
| Comando | Descripción |
|---|---|
| `/playlist save\|load\|list\|delete` | Guarda la cola como playlist y recupérala cuando quieras |
| `/fav add\|remove\|list\|play` | Tus canciones favoritas |

### Administración
| Comando | Descripción |
|---|---|
| `/settings volumen\|loop\|autoplay\|dj\|ver` | Ajustes del servidor (requiere el permiso *Gestionar servidor*) |

### General
| Comando | Descripción |
|---|---|
| `/help` | Lista todos los comandos por categoría; con `comando:<nombre>` detalla argumentos, requisitos y ejemplos (no requiere canal de voz) |
| `/status` | Latencia, uptime, servidores, cola y versiones (no requiere canal de voz) |

### Panel de botones
Cada reproducción publica un mensaje con **⏮️ ⏯️ ⏭️ 🔁 🔀 ⏹️** que refleja el estado en directo. Los botones exigen estar en el mismo canal de voz que el bot (y el rol DJ para los comandos fuertes).

## 🧱 Arquitectura

```
index.js                      Arranque, eventos de Discord y apagado ordenado
config.js                     Validación de entorno, ajustes y candado de instancia única
deploy-commands.js            Registro de slash commands
commands/*.js                 Un archivo por comando (22)
events/interactionCreate.js   Enrutado de comandos, botones y autocompletado
lib/
├─ player.js                  Estado por servidor: cola, voz, reproducción, autoplay, modo DJ, cruces, persistencia
├─ djmode.js                  Curación de la sesión DJ (bloques desde biblioteca + relacionadas)
├─ transition.js              Mezclador de PCM y decisiones de los cruces (solo modo DJ)
├─ bpm.js                     Detección de BPM (FFT + autocorrelación) y caché por URL
├─ filters.js                 DSP de los cruces: atempo, envolventes, biquads, eco
├─ ytdlp.js                   Único punto de contacto con yt-dlp y FFmpeg
├─ store.js                   Persistencia JSON atómica con escritura diferida
├─ library.js                 Playlists y favoritos por usuario
├─ ui.js                      Panel de control (embed + botones)
├─ commands.js                Carga dinámica de comandos
├─ format.js · logger.js      Utilidades
test/*.test.js                Tests unitarios (node:test)
vault/                        Documentación completa (Obsidian)
```

**Ideas clave**
- **yt-dlp como único backend**, encapsulado en un módulo. Búsqueda y metadatos en una sola llamada.
- **Opus directo**: el audio de YouTube (WebM/Opus) se envía a Discord sin transcodificar; FFmpeg solo entra para volumen, seek o formatos no-Opus.
- **Cola con `current` + `songs`**: la canción que suena va aparte de las que esperan.
- **Datos aislados**: solo `lib/store.js` escribe en disco; solo `lib/ytdlp.js` lanza procesos.
- **Cruces sin cortar la actual**: el mezclador de `lib/transition.js` recibe el PCM de las dos pistas a la vez; la saliente no para ni un frame. Si algo falla, se degrada a corte seco.
- **Permisos graduales**: `allowOutsideVoice` (p. ej. `/help`) y `djOnly` (comandos fuertes) se declaran en cada comando.

## 💾 Persistencia

Los datos viven en `.data/` (configurable con `DATA_DIR`; no se versiona):

| Archivo | Contenido |
|---|---|
| `guilds.json` | Ajustes por servidor (volumen, repetición, autoplay, modo DJ, rol DJ, canal) |
| `queues.json` | Colas en curso, con la posición de reproducción |
| `history.json` | Historial por servidor |
| `library.json` | Playlists y favoritos por usuario |

Las escrituras son **atómicas** (archivo temporal + `rename`) y agrupadas. Al arrancar, el bot **restaura las colas** y, si hay alguien en el canal de voz, **reanuda desde donde se quedó**. Para hacer una copia de seguridad, copia la carpeta `.data/` con el bot parado.

## 🧰 Desarrollo

```bash
npm test           # tests con el runner nativo de Node (sin red)
npm run lint       # ESLint
npm run format     # Prettier
```

Antes de dar un cambio por bueno:

```bash
npm test && npm run lint && npx prettier --check "**/*.js"
```

**Añadir un comando**: crea `commands/miComando.js` exportando `data` (un `SlashCommandBuilder`) y `execute(interaction)` — y, si procede, `autocomplete()` y `requiresQueue: true` —, ejecuta `npm run deploy` y reinicia el bot.

El workflow de CI (`.github/workflows/ci.yml`) ejecuta lint, comprobación de formato y tests con Node 22.

## 🩺 Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| El bot entra al canal pero **no suena** | Versión antigua de `@discordjs/voice` sin soporte DAVE | Usa `@discordjs/voice` ≥ 0.19 y Node ≥ 22.12 |
| `Unknown interaction` (código 10062) | Dos instancias del bot con el mismo token | Cierra la sobrante (el candado `.bot.lock` lo evita) |
| `yt-dlp no devolvió audio` / `HTTP 403` | Bloqueo intermitente de YouTube | Se reintenta solo; actualiza yt-dlp (`yt-dlp -U`) |
| «Sign in to confirm you're not a bot» | YouTube bloquea tu IP | Configura `YTDLP_COOKIES` y/o `YTDLP_PROXY` |
| Los comandos no aparecen | No se han registrado | `npm run deploy` |
| `Faltan variables de entorno` | `.env` ausente o incompleto | Revisa `DISCORD_TOKEN` y `CLIENT_ID` |
| No encuentra `yt-dlp` / `ffmpeg` | No están en el `PATH` | Instálalos y reabre la terminal |

Hay más casos, con su causa y solución, en [`vault/06 - Operaciones/Solución de problemas.md`](vault/06%20-%20Operaciones/Soluci%C3%B3n%20de%20problemas.md).

## 📌 Estado y limitaciones conocidas

El proyecto está **en desarrollo activo**. Lo que se ha comprobado con uso real es la reproducción básica; el resto de funciones están cubiertas por tests unitarios y están pendientes de una prueba completa en Discord. Limitaciones que conviene conocer:

- Una URL con `list=` se trata siempre como playlist, incluidas las mixes automáticas de YouTube.
- Los **cruces de DJ** solo funcionan con `/djmode` activo, y solo si se puede medir el BPM de las dos pistas (si no, corte seco). Están probados con tests, **no todavía en Discord con voz real**.
- En los slash commands no se comprueba estar en el **mismo** canal de voz que el bot (los botones sí lo comprueban).
- `/playnext` no ofrece selector de resultados (reproduce el primero); el selector es de `/play`.
- Fuente única: **YouTube**. Pensado para uno o pocos servidores y una sola instancia.

La lista completa y priorizada está en [`vault/08 - Proyecto/Deuda técnica.md`](vault/08%20-%20Proyecto/Deuda%20t%C3%A9cnica.md).

## 🧭 Hoja de ruta

Hecho: **experiencia de usuario** ✅ (selector de resultados en `/play`, `/queue` paginado, rol DJ real, carátulas, salto directo sin votación, `/status`, `/help`), **modo DJ** ✅ (`/djmode`) y **cruces de DJ con BPM empatado** ✅ (solo en el modo DJ, sin comando nuevo). Orden acordado para lo que falta: **filtros de audio y `/seek`** → **despliegue** (Docker/PM2) → **extras** (i18n, letras, más fuentes). Detalle en [`vault/08 - Proyecto/Roadmap.md`](vault/08%20-%20Proyecto/Roadmap.md).

## 📚 Documentación del proyecto

| Recurso | Para qué |
|---|---|
| [`vault/`](vault/00%20-%20Inicio.md) | Documentación completa (módulos, flujos, decisiones, datos, operaciones). Ábrelo con **Obsidian** como *vault* |
| [`MEMORY.md`](MEMORY.md) | Resumen operativo vivo: estado, decisiones, trampas conocidas y siguiente paso |
| [`AGENTS.md`](AGENTS.md) | Guía para agentes de IA y colaboradores que trabajen en el código |
| [`.env.example`](.env.example) | Plantilla de configuración |

## 📄 Licencia

Aún no se ha definido una licencia. Hasta entonces, todos los derechos reservados.

> ⚠️ Descargar audio de YouTube puede incumplir sus condiciones de servicio. Este proyecto está pensado para uso personal en servidores privados.
