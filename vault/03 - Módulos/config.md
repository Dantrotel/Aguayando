---
tags: [modulo]
file: config.js
updated: 2026-10-22
---

# `config.js`

Validación de entorno, ajustes (`settings`) y candado de instancia única.

## Exporta
`validateConfig`, `validateBinaries`, `acquireLock`, `releaseLock`, `settings`.

## `settings`
Se leen de variables de entorno al cargar el módulo. Detalle y valores por defecto en [[Variables de entorno]].

| Clave | Variable | Defecto |
|---|---|---|
| `maxQueueSize` | `MAX_QUEUE_SIZE` | 100 |
| `maxSongDuration` | `MAX_SONG_DURATION` | 0 (sin límite) |
| `playCooldownMs` | `PLAY_COOLDOWN_MS` | 3000 |
| `prefetch` | `PREFETCH` | true |
| `ytdlpCookies` | `YTDLP_COOKIES` | null |
| `ytdlpProxy` | `YTDLP_PROXY` | null |
| `dataDir` | `DATA_DIR` | `.data` |
| `autoResume` | `AUTO_RESUME` | true |
| `resumeMaxAgeH` | `RESUME_MAX_AGE_H` | 24 |
| `transitions` | `TRANSITIONS` | true |
| `transitionFadeMs` | `TRANSITION_FADE_MS` | 6000 (recorte 1000–15000) |
| `transitionLeadMs` | `TRANSITION_LEAD_MS` | 3000 (recorte 500–10000) |
| `transitionStyle` | `TRANSITION_STYLE` | `auto` (o `crossfade`/`bass`/`echo`; inválido → `auto`) |
| `bpmDetectSeconds` | `BPM_DETECT_SECONDS` | 15 (recorte 5–30) |

Los cinco últimos son los cruces de DJ ([[ADR-014 Transiciones cruzadas con emparejamiento de BPM]], [[Variables de entorno]]).

> [!warning] Peculiaridad
> Los numéricos usan `parseInt(env) || defecto`, así que **un `0` explícito vale el defecto**. `PLAY_COOLDOWN_MS=0` y `RESUME_MAX_AGE_H=0` no desactivan nada → [[Deuda técnica]].

## `validateConfig()`
Si falta `DISCORD_TOKEN` o `CLIENT_ID`, registra un error y hace `process.exit(1)`.

## `validateBinaries()`
Prueba `yt-dlp` y `ffmpeg` (`-version` y luego `--version`). Solo **avisa**; no aborta.

## `acquireLock()` / `releaseLock()`
Archivo `.bot.lock` con el PID.
- Si existe y el PID **sigue vivo** → error y salida (`process.kill(pid, 0)`; `EPERM` cuenta como vivo).
- Si existe pero el PID está muerto → aviso de «candado obsoleto» y se reemplaza.
- `releaseLock` solo borra el archivo si el PID guardado es el propio.

Motivo y detalle: [[ADR-007 Candado de instancia única]].

Usado por: [[index]], [[lib - ytdlp]], [[lib - player]], [[lib - store]], comandos.
