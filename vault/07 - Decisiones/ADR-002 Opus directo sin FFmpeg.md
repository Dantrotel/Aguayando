---
tags: [adr, audio]
status: aceptada
date: 2026-10-06
updated: 2026-10-07
---

# ADR-002 · Reproducción Opus directa, sin FFmpeg en el caso común

**Estado:** aceptada

## Contexto (el bug original)
Al pedir una canción aparecía `ERROR: unable to write data: [Errno 32] Broken pipe` y no sonaba. El código usaba `createAudioResource(stdout_de_ytdlp, { inputType: StreamType.Arbitrary })`.

**Diagnóstico reproducido** (varias ejecuciones sobre el mismo vídeo):
1. `@discordjs/voice` monta `yt-dlp → FFmpeg → demuxer Ogg` y lanza FFmpeg con `-analyzeduration 0 -loglevel 0`.
2. En ~10–30 % de los arranques FFmpeg moría con `Error opening input: Invalid data found when processing input` (decide el formato sin haber recibido bytes suficientes, porque yt-dlp tarda en empezar a escribir).
3. Al morir FFmpeg se cierra su entrada y yt-dlp, que seguía escribiendo, recibe el `Broken pipe`.
4. El mismo pipeline **sin** `-analyzeduration 0` no falló en 12 ejecuciones.

YouTube entrega `bestaudio` como **webm/opus**, que Discord admite sin transcodificar.

## Decisión
1. Leer los primeros 4 bytes del stream sin consumirlos (`peekHeader`) y decidir por **magic bytes**: `1A45DFA3` → `StreamType.WebmOpus`; `OggS` → `StreamType.OggOpus`.
2. Si el formato es Opus **y** no hace falta volumen ni seek → **sin FFmpeg** (solo yt-dlp).
3. En cualquier otro caso → FFmpeg propio a PCM `s16le 48 kHz estéreo`, **sin** `-analyzeduration 0`, con `-ss` y/o `-af volume=` según corresponda (`ffmpegArgs`).
4. Listeners de `error` en los streams de los procesos hijos (un `EPIPE` no debe tumbar Node).

Se probó antes `demuxProbe` de `@discordjs/voice`, pero devolvía `arbitrary` de forma intermitente incluso con 64 KB de sondeo; por eso la detección por firma propia.

## Consecuencias
**Positivas**: desaparece el `Broken pipe`; menos CPU y latencia (sin transcodificar); un proceso menos por pista.
**Negativas / a recordar**:
- El **volumen ≠ 100 %**, el **seek** (reanudar) y los formatos no-Opus fuerzan FFmpeg.
- Cambiar el volumen reabre la pista (corte breve) → [[Comandos de audio]].
- Hay **dos caminos** de código que mantener en [[lib - ytdlp]].

## Alternativas descartadas
- `inlineVolume` de `@discordjs/voice`: reintroduce FFmpeg con los mismos args problemáticos.
- Quedarse con `Arbitrary` y reintentar: no elimina la causa.

Relacionado: [[ADR-003 Reintentos ante 403]] · [[Flujo de reproducción]] · [[Solución de problemas]]
