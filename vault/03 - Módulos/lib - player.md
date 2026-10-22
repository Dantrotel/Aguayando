---
tags: [modulo, nucleo]
file: lib/player.js
updated: 2026-10-22
---

# `lib/player.js`

**El corazón del bot.** Guarda el estado por servidor, gestiona la voz, reproduce, avanza la cola, precarga, hace autoplay y sesiones DJ, **mezcla los cruces de DJ**, y persiste/restaura.

Estado en [[Estado de la cola]] · flujo en [[Flujo de reproducción]] · voz en [[Ciclo de vida de la voz]].

## Exporta
`getQueue`, `getList`, `getVoiceConnection`, `enqueue`, `playNext`, `ensurePlaying`, `playCurrent`, `queues`, `destroyQueue`, `setChannelEmpty`, `destroyAll`, `saveAndDestroyAll`, `currentPositionMs`, `setQueueUpdateHandler`, `notifyUpdate`, `skip`, `jumpTo`, `setVolume`, `setLoop`, `setAutoplay`, `setDjMode`, `djFill`, `shuffle`, `removeAt`, `clearUpcoming`, `restoreQueues`, `persistQueues`.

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
| `skip(id, canal?)` | `skipFlag = true` + `stopAndAdvance`; `canal` (el del usuario) pasa a `queue.channel` por si la cola estaba detenida. **Salto directo**: no cuenta oyentes ni votos (→ [[ADR-012 Salto directo sin votación]]) |
### Ajustes
`setVolume(id, vol, canal?)` — el volumen se aplica en FFmpeg, así que si hay audio en curso (sonando o en pausa) marca `queue.restart = { seekMs }` y para el player; `onTrackEnd` reabre **la misma pista en esa posición** con el volumen nuevo. Si solo se está cargando, no hace nada más: `playCurrent` lee el volumen al construir el recurso. · `setLoop(id, modo)` · `setAutoplay(id, on)` · `setDjMode(id, on, userId?, canal?)` — sesión DJ ([[ADR-013 Modo DJ sin locución]]): al activar guarda `djUserId`/`channel`, persiste en `guilds.json` y lanza el primer `djFill()` si quedan menos de 6 en espera; al desactivar limpia `djPicked`.
### Ciclo de vida
`destroyQueue(id, {persist})` · `destroyAll({persist})` · **`saveAndDestroyAll()`** · `setChannelEmpty(id, vacío)`.
### Persistencia
`persistQueues()` · `restoreQueues(client)` (restaura el estado **y** recupera `channel`/`textChannel` aunque no reanude, para no perder `voiceChannelId`). Internas: `persistGuild` (**fusiona**, no reemplaza), `persistHistory`, `serializeQueue` (`voiceChannelId` = conexión → último `queue.channel` conocido).
### Panel
`setQueueUpdateHandler(fn)` y `notifyUpdate(id)` → [[Panel de control]].

## Funciones internas clave
- **`onTrackEnd`** — decide qué suena después. Lo primero que hace es mirar `queue.restart`: si está, **reabre la misma pista** (en `seekMs`) sin tocar la cola; si no, aplica loop → siguiente → **relleno del modo DJ (si está activo, ≤ 2 en espera)** → autoplay → idle. Diagrama en [[Flujo de reproducción]].
- **`stopAndAdvance(id)`** — `player.stop()`, pero si el player ya está *idle* (cola restaurada sin reproducir; `stop()` no emite el evento) llama a `onTrackEnd` a mano. Lo usan `skip`, `removeAt(1)` y `jumpTo(n>1)`; evita el `skipFlag` colgado. Si hay una carga en curso (`queue.loading`), delega en `stop()` y la guarda la resuelve `playCurrent`.
- **`currentPositionMs(queue)`** — posición real = `positionBaseMs` (desde dónde empezó el stream, por un seek) + `playbackDuration`. La usan `serializeQueue` y `/nowplaying`.
- **`isPlayerActive(queue)`** — `true` si el player está `playing`, `paused` o `autopaused` (distinto de «cargando» o *idle*).
- **`acquireOpened` / `maybePrefetch` / `closePrefetch`** — precarga de la siguiente pista.
- **`handleTrackFailure`** — salta pistas rotas; tras 3 fallos **consecutivos** detiene la cola (`failStreak` se reinicia al reproducir con éxito).
- **`autoQueueRelated`** — radio infinita. Ver abajo.
- **`djFill(id)`** — bloque del modo DJ (ver debajo); guarda anti-solape `djFillInFlight`.
- **`useMixMode` / `maybeAnalyze` / `armTransition` / `spawnIncoming` / `beginMixFade` / `finishTransition` / `cancelTransition` / `onSourceGone` / `teardownMix`** — ciclo de vida de los cruces (ver sección propia más abajo).
- **`startPositionTicker`** — guarda la cola cada 10 s para conservar `positionMs`.
- **`connectToChannel`** — `joinVoiceChannel` + manejo de `Disconnected`/`Destroyed`.

## Autoplay (`autoQueueRelated`)
Se llama desde `onTrackEnd` si la cola queda vacía, `queue.autoplay` está activo, **no** fue un salto manual y **`queue.djMode` está desactivado** (el modo DJ manda → [[ADR-013 Modo DJ sin locución]]).
1. Evita concurrencia (`autoQueueInFlight`) y repetir el mismo origen (`autoSeed`).
2. `ytdlp.resolveRelated(seed.url, 10)`.
3. Filtra lo ya visto: historial, la semilla y lo que ya esté en cola.
4. Encola hasta **5** (con `requestedBy = null`) y arranca con `ensurePlaying` si el player estaba *idle* (con la guarda de carga en curso).
5. Si no hay nuevas o falla → camino de inactividad normal.
Decisión: [[ADR-006 Autoplay opt-in]].

## Modo DJ (`djFill`)
Se llama desde `onTrackEnd` cuando `queue.djMode` está activo y quedan **≤ `LOW_WATER` (2)** en espera —relleno **proactivo**, antes de que se agote— y también desde `setDjMode` al activar.
1. Anti-solape con `djFillInFlight` (una sola petición en vuelo por servidor).
2. Curación pura en [[lib - djmode]]: `libraryFor(djUserId)` (favs + playlists) → `pickBlock(...)` → `{ songs, seed, rest }`.
3. Descubrimiento: `ytdlp.resolveRelated(seed, need)` para completar el bloque de 6; si falla o viene corto, se rellena con `rest` (biblioteca sobrante).
4. Revalida la cola tras el `await` (`djMode` sigue activo y sin duplicados vía `buildSeen`) y encola con `enqueue` (para ante `queue-full`/`too-long`); registra cada url en `djPicked` (máx. 50).
5. `ensurePlaying` si había cola vacía + `notifyUpdate` + `persistQueues`.
Decisión: [[ADR-013 Modo DJ sin locución]].

## Transiciones DJ (modo DJ)
Solo con `queue.djMode` + `settings.transitions` + BPM fiable de ambas pistas → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]. Estado nuevo en la cola: `mixer` (mezclador vivo entre pistas), `transition` (cruce pendiente/activo), `tempoRatio`, `mixIndex` (estilo rotatorio).
1. **`useMixMode(queue, song)`** — decide si `playCurrent` construye el recurso por el mezclador en vez del camino normal (Opus directo/FFmpeg). `teardownMix` cierra el mezclador anterior; es **idempotente** y se invoca en `destroyQueue`, `onTrackEnd` y al construir un recurso nuevo.
2. **`maybeAnalyze(id)`** — `bpm.ensure(url)` de la actual y de la siguiente en segundo plano (tras cada `maybePrefetch`); no bloquea.
3. **`armTransition(id)`** — `plan({durationMs, fadeMs, leadMs, seekMs})` + BPM de ambas (`bpm.get`) → temporizador de `spawnInMs` (duración − fade − lead). Sin BPM, pista corta, `loop=track` o sin siguiente → **no se arma** (corte seco al final).
4. **`spawnIncoming(id)`** — abre la entrante (usa el prefetch si existe) con **`atempo` en sus argumentos FFmpeg** (`tempoPlan`: la saliente manda, ratio recortado a 0.75–1.33), la añade al mezclador en prebúfer inaudible y arranca la envolvente al llegar el momento.
5. **`beginMixFade`** — `mixer.beginMix({ fadeFrames, effect })`; el estilo sale de `djmode.styleFor(mixIndex)`.
6. **`finishTransition`** (evento `mixdone`) — el libro: `current = B` (y B se quita de `songs`), **`positionBaseMs = −incomingStartMs`**, historial, `loop=queue` re-encola A, `djFill` por baja reserva, `queue.procs = mixer.procs()`, rearma el siguiente cruce, `notifyUpdate` + `persistQueues`, y `maybePrefetch`/`maybeAnalyze` de la nueva pareja.
7. **`cancelTransition`** — en `/skip`, `/stop`, `jumpTo`, `removeAt` (1 y 2), `clearUpcoming`, `shuffle`, `playNext`, `setLoop('track')`, `setDjMode(off)` y el **reinicio por volumen**. Matar la entrante a mitad de cruce hace que el mezclador **recupere** el nivel de la saliente (~80 ms); si el cruce ya se consolidó, el cambio es normal. `onSourceGone` cubre la avería de la entrante por su cuenta.
8. **Posiciones** — con el mezclador, `playbackDuration` abarca las dos pistas; `positionBaseMs = −incomingStartMs` lo reencuadra (sigue valiendo `positionBaseMs + playbackDuration`).

## Reglas que no se deben romper
1. Todo cambio de cola → invalidar prefetch + `persistQueues()`.
2. Apagar con `saveAndDestroyAll()`, nunca `destroyAll()` → [[ADR-009 Apagado que guarda antes de destruir]].
3. `destroyQueue` borra del mapa **antes** de destruir la conexión (evita recursión).
4. `player` no importa `ui`: usa el callback.

## Tests
`test/player.test.js` cubre cola, límites, persistencia, apagado, autoplay (estado) y la cola inerte restaurada (`ensurePlaying` arranca/ignora con carga, `skip`/`removeAt(1)` avanzan, `restoreQueues` conserva los canales). `test/skip.test.js` cubre el comando `/skip` (salto directo aunque haya 5 oyentes, canal equivocado y nada reproduciéndose). `test/djmode.test.js` cubre la curación y la integración del modo DJ (bloque inicial, baja reserva, precedencia sobre autoplay, persistencia; con `TRANSITIONS=false` para usar el camino normal). `test/transition.test.js` cubre los cruces (decisiones puras, mezclador e integración: cruce completo con atempo, cancelación con `/skip` y corte seco sin BPM). La reproducción real con voz no se prueba en tests → [[Guía de desarrollo]].

Dependencias: [[lib - ytdlp]], [[lib - store]], [[lib - djmode]], [[lib - transition]], [[lib - bpm]], [[config]], [[lib - logger]].
