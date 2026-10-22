---
tags: [proyecto, deuda]
updated: 2026-10-22
---

# Deuda técnica y limitaciones conocidas

Registro **honesto** de lo que no funciona del todo o no está verificado. Resumen corto en `MEMORY.md`. Gravedad: 🔴 afecta al uso · 🟠 limitación notable · 🟡 menor.

## Abiertos

### 🟠 Voz obligatoria para casi todos los comandos
`interactionCreate` exige estar en un canal de voz para todos los comandos salvo `/help` y `/status` (`allowOutsideVoice`). Es una decisión heredada; probablemente solo debería aplicarse a los que afectan a la reproducción (`/queue`, `/history`, `/settings`, `/playlist list`… siguen pidiéndola).

### 🟠 En slash no se comprueba el mismo canal que el bot
Los **botones** exigen estar en el canal del bot; los slash commands solo piden estar en *algún* canal de voz. Alguien desde otro canal podría controlar la reproducción (en `/skip` sí se comprueba —es el heredado del antiguo voto-skip—, pero no en el resto).

### 🟠 `/playnext` no ofrece selector
El selector de resultados es de `/play`; `/playnext` sigue cogiendo el primer resultado de la búsqueda.

### 🟠 Una URL con `list=` siempre es playlist
Pegar `…watch?v=X&list=RDX` encola hasta 50 de la mix en vez de solo `X`. Habría que distinguir mixes `RD…`/`start_radio` de playlists reales.

### 🟠 Los `0` explícitos no desactivan nada
`PLAY_COOLDOWN_MS=0` vale 3000 y `RESUME_MAX_AGE_H=0` vale 24 (`parseInt(x) || defecto`). La rama `playCooldownMs <= 0` de `play.js` es inalcanzable. Usar `Number.isFinite` en vez de `||`. → [[Variables de entorno]]

### 🟠 Los cruces de DJ solo se han probado con tests
`/djmode` y los cruces (BPM, `atempo`, cancelaciones) funcionan con mocks y streams simulados; **falta la prueba con voz real**: oír el emparejamiento de tempo, comprobar la calidad del `atempo` (cambia el tono) y vigilar la CPU con yt-dlp + FFmpeg + mezclado a la vez → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]].

### 🟡 Los cruces no se ajustan por servidor
Todo es global por `.env` (`TRANSITIONS`, `TRANSITION_FADE_MS`, `TRANSITION_LEAD_MS`, `TRANSITION_STYLE`, `BPM_DETECT_SECONDS`). Un `/settings djmode fade/estilo` por servidor es la mejora prevista.

### 🟡 `autoQueueRelated` no programa la desconexión si `seed === autoSeed`
En ese caso retorna sin pasar por el camino de inactividad; el bot podría quedarse conectado sin nada que reproducir. Caso raro (mismo origen dos veces seguidas).

### 🟡 Otros
- `/volume` y la reanudación reabren la pista con FFmpeg (corte de ~2 s al cambiar el volumen).
- El botón `prev` asume que `history[length - 2]` es la anterior.
- Sin límite de tamaño ni de número de playlists/favoritos por usuario; el nombre de la playlist no se valida.
- `buildResource` está exportado pero ya no se usa (código muerto).
- El panel no se redibuja tras un reinicio hasta el siguiente comando o evento.
- `loop: queue` combinado con autoplay no está probado.
- Los `execute` de la mayoría de comandos no tienen tests (sí los de `/queue`, `/play` y `/skip`); el selector, el rol DJ y `/skip` **solo** están probados con mocks.
- **El CI no se ha ejecutado nunca**: hay repo git local (commit `9c27103`) pero sin remoto → [[Calidad y CI]].

## Verificado en vivo vs solo en tests
| Verificado en vivo | Solo tests o mocks |
|---|---|
| `/play` con voz real (registros tras actualizar a voice 0.19) | Panel y botones (incluidas sus comprobaciones de canal/rol) |
| Arranque, `deploy`, bloqueo de segunda instancia, candado obsoleto | Autocompletado en el cliente |
| `resolve`, `resolvePlaylist`, `resolveRelated`, `autocomplete` contra YouTube real | `/playlist`, `/fav`, `/settings` |
| Seek con FFmpeg (el player llegó a `playing`) | Reanudación tras reinicio, apagado con Ctrl+C |
| `git init` + primer commit (sin remoto, CI sin ejecutar) | Autoplay con voz, prefetch con voz, `/volume` corregido |
| | Cola inerte restaurada (arranque, skip/remove, canal conservado) |
| | Fase D entera: selector de `/play`, `/queue` paginado, rol DJ, `/skip`, `/status`, carátulas |
| | Modo DJ (`/djmode`) y **cruces con BPM** (mezclador, atempo, cancelaciones) — con `ytdlp` simulado |

## Cerrados con la Fase D (2026-10-07)
`/queue` con colas largas (ahora paginado) · botones sin comprobar canal de voz · rol DJ guardado pero sin aplicar (ahora `djOnly` + `lib/dj.js`) · pie del embed con ID crudo (ahora mención en un campo). Detalle en [[Historial de fases]].

## Corregidos el 2026-10-07 (para el registro)
Apagado que borraba `queues.json` ([[ADR-009 Apagado que guarda antes de destruir]]) · `persistGuild` que borraba `djRoleId` · `failStreak` no consecutivo · `/volume` que saltaba la pista · `/skipto 1` que saltaba en vez de reiniciar · `positionMs` sin el seek · CI en Node 20 · **cola restaurada sin reproducir que quedaba inerte**: `/play`, `/playnext`, `/playlist load` y `/fav play` llaman siempre a `ensurePlaying` (con guarda de `queue.loading`), `skip`/`removeAt(1)`/`jumpTo(n)` usan `stopAndAdvance` (avanzan a mano cuando el player está idle, `stop()` no emite el evento y dejaba `skipFlag` colgado), `/resume` arranca la cola detenida y `/pause` responde con honestidad; `restoreQueues` recupera `channel`/`textChannel` aunque no reanude y `serializeQueue` conserva `voiceChannelId` como respaldo. Detalle en [[Historial de fases]].

Ver: [[Roadmap]] · [[Solución de problemas]]
