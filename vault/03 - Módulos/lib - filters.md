---
tags: [modulo, audio, dsp]
file: lib/filters.js
updated: 2026-10-22
---

# `lib/filters.js`

Matemática pura para las transiciones de DJ: cadenas para FFmpeg y DSP en JS sobre PCM s16le 48 kHz estéreo. **Sin procesos, sin estado de red** → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]].

> No confundir con la **Fase C** del [[Roadmap]] (menú `/filter` con bassboost/nightcore…): eso sigue pendiente y ampliará este mismo archivo con su mapa de cadenas `-af`.

## Constantes
| Constante | Valor | Qué es |
|---|---|---|
| `SAMPLE_RATE` | 48000 | Frecuencia de todo el pipeline PCM |
| `FRAME_BYTES` | 4 | Muestra estéreo de 16 bits (L+R) |
| `TEMPO_MIN` / `TEMPO_MAX` | 0.75 / 1.33 | Rango musical del emparejamiento de tempo |

## Exporta
| Pieza | Qué hace |
|---|---|
| `clampTempo(ratio, min?, max?)` | Recorta un ratio de tempo (inválido → 1) |
| `atempoChain(ratio)` | Cadena `atempo` de FFmpeg para un ratio; **encadena** instancias cuando sale de 0.5–2 (el límite por filtro de FFmpeg) |
| `equalPower(progress)` | `{ a, b }` con `cos`/`sin`: ganancias de cruce de potencia igual (`cos²+sen² = 1`) |
| `linearGain(progress)` | Ganancia lineal 0..1 (colas de eco, rampas) |
| `lowpassCoefs(sr, cutoffHz, q?)` | Coeficientes de un paso bajo biquad (RBJ cookbook) normalizados |
| `LowpassStereo` | Paso bajo con estado por canal → separa la banda grave en el estilo `bass` (bicolector) |
| `EchoTail` | Retardo circular con realimentación → estilo `echo` (la cola muere con `wet → 0`) |

## Quién lo usa
- [[lib - transition]] — `PcmMix` llama a `equalPower`/`LowpassStereo`/`EchoTail` durante la envolvente.
- [[lib - ytdlp]] — `ffmpegArgs(…, filter)` usa `atempoChain` para el `atempo` de la entrante.
- [[lib - bpm]] — importa `SAMPLE_RATE`.

Tests: `test/filters.test.js` (tempo, cadenas, ganancias y biquads con valores de referencia).

Ver: [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]] · [[lib - transition]] · [[lib - bpm]]
