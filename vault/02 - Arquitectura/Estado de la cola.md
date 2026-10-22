---
tags: [arquitectura, estado]
updated: 2026-10-22
---

# Estado de la cola

Cada servidor tiene un objeto `queue` en el `Map` `queues` (clave: `guildId`), creado por `getQueue(guildId)` en [[lib - player]]. Vive **en memoria**; lo reproducible se persiste → [[Persistencia y reanudación]].

## Campos
| Campo | Tipo | Descripción |
|---|---|---|
| `current` | `song \| null` | Pista sonando o cargando |
| `songs` | `song[]` | Pistas **en espera** (sin la actual) |
| `player` | `AudioPlayer` | Reproductor de `@discordjs/voice` |
| `connection` | `VoiceConnection \| null` | Conexión de voz |
| `channel` | `VoiceChannel \| null` | Canal de voz donde reproducir |
| `textChannel` | `TextChannel \| null` | Canal donde se dibuja el panel |
| `procs` | `ChildProcess[] \| null` | Procesos de la pista actual (yt-dlp, ffmpeg) |
| `prefetch` | `{ song, opened } \| null` | Siguiente pista ya abierta |
| `loading` | `song \| null` | Pista que se está preparando |
| `skipFlag` | `boolean` | Se pidió saltar (evita repetir en modo pista y descarta cargas) |
| `loop` | `'off' \| 'track' \| 'queue'` | Modo de repetición |
| `volume` | `number` (0–2) | Volumen (1 = 100 %) |
| `autoplay` | `boolean` | Radio infinita activa |
| `djMode` | `boolean` | Sesión DJ activa (relleno proactivo desde la biblioteca) → [[ADR-013 Modo DJ sin locución]] |
| `djUserId` | `string \| null` | Usuario cuya biblioteca alimenta la sesión |
| `djPicked` | `string[]` | urls ya pinchadas por el DJ en la sesión (máx. 50; evita repetir) |
| `mixer` | `PcmMix \| null` | Mezclador de los cruces; **vive entre pistas** y solo existe con djMode → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]] |
| `transition` | `rec \| null` | Cruce armado/activo: `{ plan, songA, nextUrl, style, armAt, spawnTimer, fadeTimer, incoming, ratio }` |
| `tempoRatio` | `number` | Último `atempo` consolidado (1 = natural; se restablece al construir cada recurso) |
| `mixIndex` | `number` | Contador que rota el estilo de la envolvente con `TRANSITION_STYLE=auto` |
| `positionBaseMs` | `number` | Desde dónde empezó el stream actual (seek). Posición real = esto + `playbackDuration` |
| `restart` | `{ seekMs } \| null` | Si está, `onTrackEnd` reabre **la misma pista** en `seekMs` en vez de avanzar (cambio de volumen, `/skipto 1`) |
| `history` | `song[]` | Últimas reproducidas (máx. 50) |
| `resource` | `AudioResource \| null` | Recurso actual (tiene `.volume` si es PCM) |
| `idleTimer` / `leaveTimer` / `positionTimer` | timers | Inactividad, canal vacío, guardado de posición |
| `panelMessage` | `Message \| null` | Mensaje del panel de botones |

Campos que se crean **dinámicamente** (no están en el literal inicial): `failStreak` (fallos de pista consecutivos) y `autoSeed` (URL de origen del último autoplay).

## Una canción (`song`)
```js
{ title, url, duration /* s o null */, thumbnail /* URL de carátula o null */, requestedBy /* userId o null */ }
```
`requestedBy` es `null` en las canciones que añaden el autoplay **y el modo DJ**. `thumbnail` se captura en `resolve`/`search` y lo usan el panel y `/nowplaying` (si no hay, no se añade carátula).

## Posiciones (1-based sobre la lista completa)
`getList(queue)` devuelve `[current, ...songs]`. Los comandos que reciben una **posición** (`/remove`, `/skipto`) la interpretan sobre esa lista: la posición 1 es la actual.

> [!warning] Invariante clave
> `current` **no** está dentro de `songs`. Esta separación evita errores de índice → [[ADR-005 Cola con current y songs]].

## Operaciones y su efecto sobre prefetch/persistencia
| Operación | Invalida prefetch | Persiste cola |
|---|---|---|
| `enqueue` | si pasa a ser la siguiente (vía `maybePrefetch`) | sí |
| `playNext` | sí | sí |
| `shuffle` | sí | sí |
| `removeAt` (pos 2) | sí | sí |
| `clearUpcoming` | sí | sí |
| `jumpTo` | sí | (al reproducir) |
| `setVolume` / `setLoop` | no | sí (+ `guilds.json`) |

Además, **cualquier operación que toque `songs[0]` o la pista actual cancela el cruce en curso o pendiente** (`cancelTransition`: `/skip`, `/stop`, `jumpTo`, `removeAt`, `clearUpcoming`, `shuffle`, `playNext`, `setLoop('track')`, volumen, `djmode off`).

Regla del proyecto: **cualquier cambio de cola debe invalidar la precarga y llamar a `persistQueues()`**.

Ver: [[Flujo de reproducción]] · [[Ciclo de vida de la voz]]
