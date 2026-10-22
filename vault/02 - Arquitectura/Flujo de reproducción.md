---
tags: [arquitectura, flujo]
updated: 2026-10-22
---

# Flujo de reproducción

## De `/play` al audio

```mermaid
sequenceDiagram
  actor U as Usuario
  participant EIC as interactionCreate
  participant P as commands/play
  participant Y as lib/ytdlp
  participant PL as lib/player
  participant D as Discord (voz)

  U->>EIC: /play "tu deidad"
  EIC->>EIC: ¿usuario en canal de voz? ¿cooldown?
  EIC->>P: execute(interaction)
  P->>Y: resolve(query)
  Y-->>P: { title, url, duration }
  P->>PL: enqueue(guildId, song)
  alt cola estaba vacía
    P->>PL: ensurePlaying(guildId, canal)
    PL->>PL: playCurrent()
    PL->>Y: openStream(url)  (reintentos x3)
    Y-->>PL: { proc, stream, type }
    PL->>Y: resourceFromOpened(opened, {volume, seekMs})
    PL->>D: player.play(resource)
    PL->>PL: maybePrefetch() de la siguiente
  end
  P-->>U: "🎶 Reproduciendo: ..."
```

## Pasos detallados de `playCurrent(guildId, seekMs)`
1. Cancela el temporizador de inactividad y conecta a voz si hace falta ([[Ciclo de vida de la voz]]).
2. Marca `queue.loading = song`.
3. **`acquireOpened`**: usa el stream precargado si es de esta canción; si no, `openStream(url)`.
4. Si falla → `handleTrackFailure` (salta la pista, con tope de fallos consecutivos).
5. Si mientras tanto la pista cambió o se saltó (`skipFlag`) → cierra el stream y avanza.
6. **`resourceFromOpened`** decide el camino:
   - **Modo DJ con transiciones** (`useMixMode`): en vez del recurso normal, `pcmFromOpened` entrega el **PCM crudo** al **mezclador** [[lib - transition]] (`queue.mixer`), que ya existirá si había un cruce en marcha — la actual **no** se interrumpe.
   - Opus directo (rápido) si `type` es webm/ogg **y** `volume === 1` **y** `seekMs === 0`.
   - Si no, FFmpeg a PCM (`-ss`, `-af volume=`). Ver [[ADR-002 Opus directo sin FFmpeg]].
7. Registra en el historial (sin duplicar consecutivos) y lo persiste.
8. `player.play(resource)`, fija `positionBaseMs = seekMs`, reinicia `failStreak`, notifica al panel, arranca el *ticker* de posición y guarda la cola.
9. **Precarga** la siguiente (`maybePrefetch`), **analiza BPM** (`maybeAnalyze`) y **arma el cruce** (`armTransition`).

## Cuando termina una pista (`onTrackEnd`)
```mermaid
flowchart TD
  A[Idle del player] --> RS{¿restart pendiente?}
  RS -- sí --> RR[reabrir la MISMA pista en seekMs; la cola no avanza]
  RS -- no --> B{¿skipFlag?}
  B -- no --> C{¿loop = track?}
  C -- sí --> R[repetir playCurrent]
  C -- no --> D
  B -- sí --> D
  D{¿loop = queue?} -- sí --> E[current vuelve al final]
  D -- no --> F
  E --> F[current = songs.shift]
  F --> G{¿hay current?}
  G -- sí --> H[playCurrent]
  G -- no --> I{¿autoplay, no skip y sin djMode?}
  I -- sí --> J[autoQueueRelated]
  I -- no --> K[idle: desconectar en 30 s + persistir]
  F -. ¿djMode y ≤ 2 en espera? .-> DJF[djFill: bloque nuevo del DJ]
```

El relleno del modo DJ es **proactivo**: se lanza justo después de `shift` (aunque queden canciones), con lo que el `playCurrent` de la derecha casi siempre ya tiene bloque siguiente. Con `djMode` activo el autoplay **no** se dispara (→ [[ADR-013 Modo DJ sin locución]]).

## Detección de formato (magic bytes)
`tryOpenStream` lee los primeros 4 bytes sin consumirlos (`peekHeader`):
- `1A 45 DF A3` → **webm** (EBML) → `StreamType.WebmOpus`
- `4F 67 67 53` (`OggS`) → **ogg** → `StreamType.OggOpus`
- cualquier otro → se transcodifica con FFmpeg.

Es determinista; antes se usaba `demuxProbe`, que fallaba a veces ([[Historial de fases]]).

## Saltos y cambios de cola durante la carga
`skipFlag` evita que un `/skip` mientras se prepara el audio deje una pista fantasma: al terminar de abrir, la descarta y llama a `onTrackEnd`.

## Cruces de DJ (solo con `djMode`)
Una vez por pista, y solo si hay BPM de las dos pistas:
1. `armTransition` calcula `spawnInMs = duración − fade − lead` y lanza un temporizador (si `loop=track`, pista corta o sin siguiente, **no se arma**: corte seco).
2. `spawnIncoming` abre la entrante (reutiliza el prefetch si coincide) con `atempo` aplicado en **su** FFmpeg, la añade al mezclador en prebúfer inaudible y comprueba otra vez la cola.
3. Al llegar el momento, `beginMix` cuenta la envolvente **por frames** (20 ms) y el AudioPlayer sigue leyendo la misma salida: A y B suenan a la vez con ganancias *equal-power*.
4. `mixdone` → `finishTransition`: `current = B`, `positionBaseMs = -incomingStartMs`, historia, re-encolado de A si `loop=queue`, rearma y persistencia. El mezclador **no** se recrea: B sigue saliendo por él.
5. Cualquier cambio de cola o `/skip` → `cancelTransition`: la entrante se cierra y la saliente recupera su nivel.

Detalle: [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]] · [[lib - transition]] · [[lib - player]].

Ver también: [[lib - player]] · [[lib - ytdlp]] · [[Estado de la cola]]
