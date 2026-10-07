# AGENTS.md

## Memoria y documentación (LEER PRIMERO)
- **`MEMORY.md`** (raíz) es la memoria viva del proyecto: estado, decisiones acordadas, gotchas, deuda técnica y siguiente paso. **Léelo al empezar cualquier tarea.**
- **Debes actualizar `MEMORY.md` siempre** que termines una sesión o hagas un cambio relevante (estado, decisión, bug nuevo/corregido, siguiente paso). **Máximo 60 líneas**: si te pasas, condensa en vez de truncar. Comprueba con `(Get-Content MEMORY.md).Count`.
- **`vault/`** es la documentación completa en formato Obsidian (empieza por `vault/00 - Inicio.md`). Al cambiar código, actualiza la nota afín: módulo → `03 - Módulos`, comando → `04 - Comandos`, decisión → nuevo ADR en `07 - Decisiones`, fallo → `08 - Proyecto/Deuda técnica.md`. Convenciones en `vault/99 - Plantillas/Cómo mantener este vault.md`.
- Mantén separado lo **verificado en vivo** de lo **solo probado con tests/mocks**; no afirmes de más.

## Qué es
Bot de música de Discord en Node.js (discord.js v14 + @discordjs/voice) que usa `yt-dlp` como backend de extracción. **Node >= 22.12.** Sin build (CommonJS directo), con tests (`node:test`), ESLint y Prettier. Idioma del código, comentarios y mensajes: español.

## Comandos
- `npm start` — arranca el bot (lee `.env`). Parar con **Ctrl+C** (único método que ejecuta el apagado ordenado en Windows).
- `npm run deploy` — registra/actualiza los slash commands. **Obligatorio la primera vez y cada vez que se agreguen/quiten/cambien comandos** (carga `commands/` dinámicamente).
- `npm test` — tests (runner nativo, sin red). `npm run lint` — ESLint. `npm run format` — Prettier.
- Antes de terminar: `npm test && npm run lint && npx prettier --check "**/*.js"`.
- Sintaxis rápida: `node --check <archivo.js>`.

## Setup no obvio
- Deben estar en el PATH **`yt-dlp`** y **FFmpeg** (FFmpeg vía `winget install Gyan.FFmpeg`). Si no se reconocen, cerrar y reabrir la terminal.
- `.env` requiere `DISCORD_TOKEN` y `CLIENT_ID` (hay validación explícita). `.env.example` es la plantilla. `DEBUG=true` activa logs de depuración.
- El bot se invita con scopes `bot` + `applications.commands`.

## Arquitectura
- `index.js` — entrypoint: cliente, comandos/eventos, `VoiceStateUpdate`, `restoreQueues` en `ready`, apagado ordenado (`saveAndDestroyAll()` + `store.flushAll()`).
- `config.js` — validación de entorno/binarios, **candado de instancia única** (`.bot.lock`) y `settings` (límites, cooldown, prefetch, cookies/proxy, `DATA_DIR`, `AUTO_RESUME`, `RESUME_MAX_AGE_H`).
- `lib/store.js` — persistencia JSON atómica (temp + rename) con debounce de 1 s y `flushAll`. Datos en `.data/`.
- `lib/library.js` — playlists y favoritos por usuario (sobre `store`).
- `lib/player.js` — estado por servidor en un `Map` (`queues`): cola `current` + `songs`, voz, loop, volumen, historial, **prefetch**, **autoplay**, persistencia, `restoreQueues()` y el mecanismo **`restart`** (reabrir la misma pista en su posición).
- `lib/ui.js` — panel de botones; el player lo notifica por callback (`setQueueUpdateHandler`), no lo importa.
- `lib/ytdlp.js` — **todo** lo de yt-dlp/FFmpeg: `resolve`, `resolvePlaylist`, `resolveRelated`, `autocomplete`, `openStream`, `resourceFromOpened` (volumen + seek), `ffmpegArgs`.
- `lib/commands.js` — cargador dinámico de `commands/*.js` (contrato: `category` + `data` + `execute`; opcional `autocomplete`, `requiresQueue`, `djOnly`, `allowOutsideVoice`, `examples`, `handleButton`/`handleSelect`).
- `lib/dj.js` — rol de DJ: `checkDj` solo restringe si hay `djRoleId` configurado **y** 2+ oyentes humanos (`countListeners`).
- `events/interactionCreate.js` — componentes por prefijo (`music:` → `lib/ui`; si no, nombre de comando → su `handleButton`/`handleSelect`), luego autocompletado y slash commands; exige canal de voz a todos salvo `allowOutsideVoice`, y aplica `djOnly`.
- `test/*.test.js` — tests unitarios; aíslan `DATA_DIR` temporal y fijan `PREFETCH=false`, `AUTO_RESUME=false`.
- `.github/workflows/ci.yml` — lint + format + tests en Node 22 (repo git local sin remoto: el CI aún no se ha ejecutado).

## Gotchas
- **DAVE (E2EE de voz) obligatorio desde marzo 2026**: `@discordjs/voice` >= 0.19 (Node >= 22.12) + `@snazzah/davey`. No bajar de 0.19.
- **No** se usan `@distube/ytdl-core` ni `yt-search` (eliminados). Todo YouTube va por el binario `yt-dlp`; si `/play` falla, actualizarlo (`yt-dlp -U`).
- Opus directo (`WebmOpus`/`OggOpus`, detección por magic bytes) **sin FFmpeg** si `volume === 1` y sin seek; si no, FFmpeg a PCM. **No** usar `StreamType.Arbitrary` ni `-analyzeduration 0` (FFmpeg moría al azar → `Broken pipe`).
- YouTube da `HTTP 403` intermitente (~10 %): `openStream` reintenta x3 con extracción nueva. Una pista que falla se salta; 3 fallos **consecutivos** detienen la cola (`failStreak`).
- **Una sola instancia** (`.bot.lock`); dos instancias → error `10062 Unknown interaction`.
- **Todo cambio de cola**: invalidar el prefetch (`closePrefetch`) y llamar `persistQueues()`. Las posiciones de usuario son 1-based sobre `getList(queue)`; `current` NUNCA va dentro de `songs`.
- **Apagar con `saveAndDestroyAll()`, jamás `destroyAll()`**: este persiste *después* de vaciar `queues` y borra `queues.json`.
- `persistGuild` **fusiona** en `guilds.json` (settings.js guarda ahí `djRoleId`); no reemplazar el objeto.
- **Cambiar el volumen** reabre la pista: se marca `queue.restart = { seekMs }` y `onTrackEnd` la reproduce otra vez sin avanzar. No llamar a `player.stop()` "a pelo" para reiniciar: se interpretaría como fin de pista.
- Posición real = `positionBaseMs + player.state.playbackDuration` (`currentPositionMs`); `playbackDuration` solo parte de 0 tras un seek.
- Autoplay opt-in (`/autoplay`): `autoQueueRelated()`; no se dispara tras un salto manual (`skipFlag`).
- Respuestas privadas con `flags: MessageFlags.Ephemeral` (no `ephemeral: true`, deprecado). Los errores de reproducción solo se loguean.
- Componentes (botones/menús) se enrutan por el prefijo del `customId`: `music:` → `lib/ui`; si no, el prefijo es el nombre de comando y se invoca su `handleButton`/`handleSelect`.
- Rol DJ = flag `djOnly` en el comando (solo restringe con `djRoleId` + 2+ oyentes, `lib/dj.js`). Voto-skip en `/skip` y en el botón: con <3 oyentes salta directo.
- Los numéricos de `config.js` usan `parseInt(x) || defecto`: un `0` explícito vale el defecto.
- `.env`, `node_modules`, `.bot.lock` y `.data/` están en `.gitignore`; no commitear el token ni los datos.

## Deuda conocida (resumen; detalle en `vault/08 - Proyecto/Deuda técnica.md`)
URL con `list=` siempre es playlist · `/playnext` sin selector · slash sin comprobar mismo canal que el bot (botones sí) · `/queue`, `/history`... exigen voz · `parseInt(x) || defecto` hace que un `0` no desactive nada.
