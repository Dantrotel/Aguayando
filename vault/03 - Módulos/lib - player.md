---
tags: [modulo, nucleo]
file: lib/player.js
updated: 2026-10-07
---

# `lib/player.js`

**El corazón del bot.** Guarda el estado por servidor, gestiona la voz, reproduce, avanza la cola, precarga, hace autoplay y persiste/restaura.

Estado en [[Estado de la cola]] · flujo en [[Flujo de reproducción]] · voz en [[Ciclo de vida de la voz]].

## Exporta
`getQueue`, `getList`, `getVoiceConnection`, `enqueue`, `playNext`, `ensurePlaying`, `playCurrent`, `queues`, `destroyQueue`, `setChannelEmpty`, `destroyAll`, `saveAndDestroyAll`, `currentPositionMs`, `setQueueUpdateHandler`, `notifyUpdate`, `skip`, `registerSkipVote`, `jumpTo`, `setVolume`, `setLoop`, `setAutoplay`, `shuffle`, `removeAt`, `clearUpcoming`, `restoreQueues`, `persistQueues`.

## Constantes
`IDLE_DISCONNECT_MS` 30 s · `EMPTY_CHANNEL_MS` 15 s · `RECONNECT_TIMEOUT_MS` 8 s · `HISTORY_LIMIT` 50 · `POSITION_SAVE_INTERVAL_MS` 10 s · `MAX_RESUME_SKIPS` 3.

## API pública (por tema)
### Cola
| Función | Resumen |
|---|---|
| `getQueue(id)` | Crea/recupera la cola; carga ajustes e historial persistidos |
| `getList(queue)` | `[current, ...songs]` |
| `enqueue(id, song)` | Devuelve `{ ok, position }` o `{ ok:false, reason: 'queue-full' \| 'too-long' }` |
| `playNext(id, song)` | Inserta justo tras la actual; `false` si cola llena |
| `removeAt(id, pos, canal?)` | Quita una posición (1 = la actual → salta; en cola detenida avanza a mano) |
| `clearUpcoming(id)` | Vacía `songs`; devuelve cuántas quitó |
| `shuffle(id)` | Fisher-Yates sobre `songs` (necesita ≥ 2) |
| `jumpTo(id, pos, canal?)` | Salta a una posición; `pos = 1` **reinicia la actual** desde el principio (vía `restart`; si la cola estaba detenida, la arranca) |
### Reproducción
| Función | Resumen |
|---|---|
| `ensurePlaying(id, canal, seekMs?)` | Arranca si el player está *idle* y hay `current`; ignora si `queue.loading` (evita cargar dos veces) y solo cambia el canal si se pasa uno |
| `playCurrent(id, seekMs?)` | Prepara y reproduce `current` |
| `skip(id, canal?)` | `skipFlag = true` + `stopAndAdvance`; `canal` (el del usuario) pasa a `queue.channel` por si la cola estaba detenida |
| `registerSkipVote(id, userId, canal?)` | **Voto-skip**: <3 oyentes → salta directo; 3+ → añade el voto y salta al llegar a la mayoría (`floor(n/2)+1`). Rechaza a quien no está en el canal del bot (`reason: 'wrong-channel'`). Devuelve `{ skipped, votes, needed, reason? }` |
### Ajustes
`setVolume(id, vol, canal?)` — el volumen se aplica en FFmpeg, así que si hay audio en curso (sonando o en pausa) marca `queue.restart = { seekMs }` y para el player; `onTrackEnd` reabre **la misma pista en esa posición** con el volumen nuevo. Si solo se está cargando, no hace nada más: `playCurrent` lee el volumen al construir el recurso. · `setLoop(id, modo)` · `setAutoplay(id, on)`.
### Ciclo de vida
`destroyQueue(id, {persist})` · `destroyAll({persist})` · **`saveAndDestroyAll()`** · `setChannelEmpty(id, vacío)`.
### Persistencia
`persistQueues()` · `restoreQueues(client)` (restaura el estado **y** recupera `channel`/`textChannel` aunque no reanude, para no perder `voiceChannelId`). Internas: `persistGuild` (**fusiona**, no reemplaza), `persistHistory`, `serializeQueue` (`voiceChannelId` = conexión → último `queue.channel` conocido).
### Panel
`setQueueUpdateHandler(fn)` y `notifyUpdate(id)` → [[Panel de control]].

## Funciones internas clave
- **`onTrackEnd`** — decide qué suena después. Lo primero que hace es limpiar `skipVotes` (los votos caducan al cambiar de pista) y luego mira `queue.restart`: si está, **reabre la misma pista** (en `seekMs`) sin tocar la cola; si no, aplica loop → siguiente → autoplay → idle. Diagrama en [[Flujo de reproducción]].
- **`stopAndAdvance(id)`** — `player.stop()`, pero si el player ya está *idle* (cola restaurada sin reproducir; `stop()` no emite el evento) llama a `onTrackEnd` a mano. Lo usan `skip`, `removeAt(1)` y `jumpTo(n>1)`; evita el `skipFlag` colgado. Si hay una carga en curso (`queue.loading`), delega en `stop()` y la guarda la resuelve `playCurrent`.
- **`currentPositionMs(queue)`** — posición real = `positionBaseMs` (desde dónde empezó el stream, por un seek) + `playbackDuration`. La usan `serializeQueue` y `/nowplaying`.
- **`isPlayerActive(queue)`** — `true` si el player está `playing`, `paused` o `autopaused` (distinto de «cargando» o *idle*).
- **`acquireOpened` / `maybePrefetch` / `closePrefetch`** — precarga de la siguiente pista.
- **`handleTrackFailure`** — salta pistas rotas; tras 3 fallos **consecutivos** detiene la cola (`failStreak` se reinicia al reproducir con éxito).
- **`autoQueueRelated`** — radio infinita. Ver abajo.
- **`startPositionTicker`** — guarda la cola cada 10 s para conservar `positionMs`.
- **`connectToChannel`** — `joinVoiceChannel` + manejo de `Disconnected`/`Destroyed`.

## Autoplay (`autoQueueRelated`)
Se llama desde `onTrackEnd` si la cola queda vacía, `queue.autoplay` está activo y **no** fue un salto manual.
1. Evita concurrencia (`autoQueueInFlight`) y repetir el mismo origen (`autoSeed`).
2. `ytdlp.resolveRelated(seed.url, 10)`.
3. Filtra lo ya visto: historial, la semilla y lo que ya esté en cola.
4. Encola hasta **5** (con `requestedBy = null`) y arranca con `ensurePlaying` si el player estaba *idle* (con la guarda de carga en curso).
5. Si no hay nuevas o falla → camino de inactividad normal.
Decisión: [[ADR-006 Autoplay opt-in]].

## Reglas que no se deben romper
1. Todo cambio de cola → invalidar prefetch + `persistQueues()`.
2. Apagar con `saveAndDestroyAll()`, nunca `destroyAll()` → [[ADR-009 Apagado que guarda antes de destruir]].
3. `destroyQueue` borra del mapa **antes** de destruir la conexión (evita recursión).
4. `player` no importa `ui`: usa el callback.

## Tests
`test/player.test.js` cubre cola, límites, persistencia, apagado, autoplay (estado) y la cola inerte restaurada (`ensurePlaying` arranca/ignora con carga, `skip`/`removeAt(1)` avanzan, `restoreQueues` conserva los canales). `test/skipvote.test.js` cubre el voto-skip (directo con <3, mayoría con 3+, canal equivocado y caducidad al cambiar de pista). La reproducción real con voz no se prueba en tests → [[Guía de desarrollo]].

Dependencias: [[lib - ytdlp]], [[lib - store]], [[lib - dj]], [[config]], [[lib - logger]].
