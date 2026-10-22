---
tags: [modulo, bpm, analisis]
file: lib/bpm.js
updated: 2026-10-22
---

# `lib/bpm.js`

Detección del **BPM** de una pista y caché por URL. Sin dependencias ni red propia (el audio lo trae [[lib - ytdlp]]). Decisiones en [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]].

## Método (todo JS puro)
1. **`detect(pcm, sampleRate)`**: PCM mono s16le/Float32 → envolvente de **flujo espectral** con FFT radix-2 propia (ventana `FRAME = 2048`, salto `HOP = 512`) → **autocorrelación** en el rango `55–200 BPM` → pico. Redondea a 0,1 y devuelve `null` si la correlación cae por debajo de `MIN_PEAK = 0,12` (**no fiable = sin cruce**, mejor un corte limpio).
2. **`snap(bpm)`**: normaliza al **registro canónico `[90, 180)`** (debajo duplica, encima divide). La octava deja de ser ambigua: 65 y 130 se clasifican igual.
3. Caché **`url → number|null`** (máx. 500). `null` también se cachea: una URL que no se pudo analizar no se reanaliza.

## Concurrencia
- `ensure(url)` lanza el análisis **en segundo plano** (nunca rechaza) y la guarda en la caché.
- **Máximo 2 análisis simultáneos** (`MAX_CONCURRENT`) para no disparar ráfagas de yt-dlp/FFmpeg; el resto espera en cola. Peticiones repetidas de la misma URL se deduplican (`pending`).

## Audio de entrada
`ytdlp.pcmSnippet(url, seconds)` con `settings.bpmDetectSeconds` (15 s por defecto): yt-dlp → FFmpeg a s16le mono 48 kHz, con reintento x2.

## Exporta
| Función | Qué hace |
|---|---|
| `detect(input, sampleRate?)` | Detección pura: PCM → BPM (0,1) o `null` |
| `snap(bpm)` | Al registro `[90, 180)` |
| `get(url)` | BPM conocido ya, o `null` (sin analizar / no fiable) |
| `ensure(url)` | Analiza en vuelo si hace falta; no bloquea ni falla |
| `seed(url, bpm)` | Fija un BPM conocido (prerelleno y tests) |

## Quién lo usa
- [[lib - player]] — `maybeAnalyze()` (tras `maybePrefetch` y al terminar cada pista) y `armTransition` (exige `bpm.get()` de ambas pistas para armar el cruce).

Tests: `test/bpm.test.js` (señales sintéticas: BPM conocidos, `snap`, caché y concurrencia; sin red).

Ver: [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]] · [[lib - transition]] · [[lib - ytdlp]]
