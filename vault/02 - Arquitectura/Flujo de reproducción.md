---
tags: [arquitectura, flujo]
updated: 2026-10-07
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
   - Opus directo (rápido) si `type` es webm/ogg **y** `volume === 1` **y** `seekMs === 0`.
   - Si no, FFmpeg a PCM (`-ss`, `-af volume=`). Ver [[ADR-002 Opus directo sin FFmpeg]].
7. Registra en el historial (sin duplicar consecutivos) y lo persiste.
8. `player.play(resource)`, fija `positionBaseMs = seekMs`, reinicia `failStreak`, notifica al panel, arranca el *ticker* de posición y guarda la cola.
9. **Precarga** la siguiente (`maybePrefetch`).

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
  G -- no --> I{¿autoplay y no fue skip?}
  I -- sí --> J[autoQueueRelated]
  I -- no --> K[idle: desconectar en 30 s + persistir]
```

## Detección de formato (magic bytes)
`tryOpenStream` lee los primeros 4 bytes sin consumirlos (`peekHeader`):
- `1A 45 DF A3` → **webm** (EBML) → `StreamType.WebmOpus`
- `4F 67 67 53` (`OggS`) → **ogg** → `StreamType.OggOpus`
- cualquier otro → se transcodifica con FFmpeg.

Es determinista; antes se usaba `demuxProbe`, que fallaba a veces ([[Historial de fases]]).

## Saltos y cambios de cola durante la carga
`skipFlag` evita que un `/skip` mientras se prepara el audio deje una pista fantasma: al terminar de abrir, la descarta y llama a `onTrackEnd`.

Ver también: [[lib - player]] · [[lib - ytdlp]] · [[Estado de la cola]]
