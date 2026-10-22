---
tags: [modulo, transiciones, djmode]
file: lib/transition.js
updated: 2026-10-22
---

# `lib/transition.js`

Mezclador de PCM **y** decisiones puras de los cruces de DJ. Decisiones en [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]. Solo lo usa [[lib - player]] (y sus tests).

## Dos mitades en un archivo
1. **`PcmMix`** (clase `EventEmitter`): el mecanismo de mezcla F4' — la pista A nunca se interrumpe, su PCM entra en el mismo mezclador que sale hacia Discord.
2. **Funciones puras** (`plan`, `shouldOpen`, `tempoPlan`, `isEnoughAudio`): todo el «¿se arma el cruce?» sin tocar streams, fácil de testear.

## `PcmMix`: cómo funciona
| Pieza | Detalle |
|---|---|
| Salida | `PassThrough` (`mix.out`) → `createAudioResource(out, { inputType: StreamType.Raw })` → pipeline `PCM → opus.Encoder` de @discordjs/voice; el AudioPlayer la consume con `resource.read()` cada 20 ms |
| Fuentes | `addSource(stream, { procs, song, isIncoming })`: cada stream (stdout de FFmpeg) tiene su **fifo** con techo de ~2 s; solo la **activa** se consume (la entrante prebúffa inaudible) |
| Bombeo | `_drain` lee con `read()` **sin tamaño** (`read(n)` devuelve `null` si hay menos de `n` bytes y el stream no acabó → dejaría el fifo sin reponer) y `_pump` escribe `CHUNK_FRAMES` (960 = 20 ms) respetando el backpressure (`writePending` + evento `drain`) |
| Cruce | `beginMix({ fadeFrames, effect })`: envolvente contada **por frames emitidos**, no por reloj. `crossfade` = ganancias *equal-power*; `bass` = bicolector LP de 2 pasos; `echo` = delay con realimentación (wet 0→1 en el 15 % inicial, →0 en el 30 % final) |
| Cierre | `_settleMix` al llegar el final de la envolvente: **retira la saliente antes de emitir `mixdone`** (así `procs()` solo devuelve procesos vivos), la entrante deja de ser «entrante» (`isIncoming = false`) y sirve de saliente en la próxima ronda → **el mezclador vive entre pistas** |
| Aborto | `_fail`/`removeSource` a mitad de cruce → `mixAborted`; la saliente **recupera** su nivel (`recover`, rampa de ~80 ms) y sigue sonando: nunca hay silencio |
| Destruir | `destroy()` cierra la salida y mata todos los `procs` de todas las fuentes |

**Eventos:** `mixdone { incoming }` (cierre de cruce → el player consolida el libro) · `sourcegone { source, reason }` (fuente retirada; el player usa el de la entrante para detectar averías).

**Getters:** `incomingStartMs` (momento, en ms desde el inicio de la salida, en el que arrancó la entrante → base de posiciones), `mixing`, `procs()`.

## Funciones puras
| Función | Qué devuelve |
|---|---|
| `plan({ durationMs, fadeMs, leadMs, seekMs })` | `{ ok, spawnInMs, fadeFrames }` o `ok:false` (pista demasiado corta, sin margen…) |
| `shouldOpen(opts)` | Si merece **preabrir** la entrante (duplica de `spawnInMs` cuando queda mucho audio) |
| `tempoPlan(bpmOut, bpmIn)` | `{ ok, ratio, filter }`; `filter` = cadena `atempo` para FFmpeg, `ok:false` si falta algún BPM |
| `isEnoughAudio(durationMs, ratio, fadeMs)` | Si la entrante, tras el `atempo`, sigue siendo más larga que el cruce (no repetir bucles raros) |

## Constantes
`CHUNK_FRAMES` 960 (20 ms) · fifo ~384000 bytes (≈2 s) · `FADE_MIN_MS` 1000 / `FADE_MAX_MS` 15000 (recorte compartido con [[config]]).

## Quién lo usa
- [[lib - player]] — `useMixMode`, `armTransition`, `spawnIncoming`, `beginMixFade`, `finishTransition`, `cancelTransition`, `teardownMix`.
- `test/transition.test.js` — decisiones puras, unidades del mezclador (cruce, avería, destroy) e integración con el player.

Ver: [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]] · [[lib - bpm]] · [[lib - filters]] · [[lib - player]]
