---
tags: [decision, djmode, audio, transiciones]
status: aceptada
date: 2026-10-22
---

# ADR-014 · Transiciones de DJ con cruce solapado y emparejamiento de BPM

**Estado:** aceptada (siguiente fase tras [[ADR-013 Modo DJ sin locución]]). Sin comando nuevo → no requiere `npm run deploy`.

## Contexto
El usuario pidió que el modo DJ suene **como una sesión de DJ real**:
- **«Las canciones tienen que estar empatadas en BPM; da lo mismo si son con BPM distintos: el bot debe empatarlas primero»** → el tempo de la entrante se fuerza al de la saliente.
- **«2A»**: transición **solapada** (la saliente baja mientras la entrante sube), no corte seco.
- Mashups/mezclas de dos pistas a la vez: descartados por el usuario («olvídalos por ahora»).

Restricciones acordadas para la v1: solo dentro del **modo DJ**; configuración **por variables de entorno** (sin tocar comandos); **degradación a corte seco** ante cualquier fallo; cancelación limpia en `/skip`, `/stop`, cambio de volumen, `loop=track` y desactivar `/djmode`.

## Decisión

### 1. Mezclador de PCM en Node (F4') — no `amix` de FFmpeg
`lib/transition.js` → **`PcmMix`**: un `PassThrough` de salida que consume un player real (se crea con `createAudioResource(mixer.out, { inputType: StreamType.Raw })`, que monta el pipeline `PCM → opus.Encoder` de `@discordjs/voice`).
- La pista **A nunca se interrumpe**: su proceso sigue corriendo y su PCM entra en el mezclador → **cero error de sincronía en el traspaso**.
- Cada fuente tiene su **fifo** (techo de ~2 s) para absorber la diferencia de ritmo entre la salida (que consume el AudioPlayer a 20 ms por paquete) y la entrada.
- **Envoltura**: ganancias *equal-power* (`cos`/`sin`) durante el cruce; `bass` (bicolector de 2 pasos con biquad LP) y `echo` (delay con realimentación; el wet sube 0→1 en el primer 15 % y baja a 0 en el último 30 %) son DSP en JS sobre esa misma envoltura.
- El mezclador **sobrevive entre pistas**: al cerrar un cruce (`_settleMix`) la entrante pasa a ser la saliente de la siguiente ronda (flag `isIncoming`), sin recrearlo.

### 2. Tempo: la saliente manda
- `lib/filters.js` expone `clampTempo` (ratio en `[0.75, 1.33]`), `atempoChain` (cadena `atempo=…` de FFmpeg, encadenando factores cuando el límite por filtro es de 0.5–2.0).
- `transition.tempoPlan(bpmA, bpmB)` → `{ ok, ratio, filter }`. **El ratio se aplica solo a la entrante** (FFmpeg de su propio `pcmFromOpened`), para no tocar el audio que ya está sonando. `queue.tempoRatio` se restablece en `playCurrent`.
- Sin BPM fiable de alguna de las dos pistas → `ok:false` → **corte seco** (misma degradación que ante cualquier fallo).

### 3. BPM: detector propio, sin dependencias
`lib/bpm.js`: FFT (ventana 2048, salto 512) + flujo espectral → autocorrelación → `snap` al registro canónico `[90, 180)` (arriba de 180 se baja una octava).
- Audio real obtenido con `ytdlp.pcmSnippet(url, seconds)` (yt-dlp → FFmpeg a s16le mono 48 kHz; reintento x2).
- **Caché por URL** con dedupe de peticiones en vuelo y **límite de 2 concurrencias**; `bpm.seed(url, bpm)` para sembrar desde tests o datos ya conocidos.
- El análisis es **asíncrono y no bloquea** (`maybeAnalyze`), pero el cruce solo se arma si `bpm.get()` ya devuelve valor.

### 4. Ciclo de vida (todo en [[lib - player]])
- `armTransition` en `playCurrent` → `plan({ durationMs, fadeMs, leadMs, seekMs })` → temporizador de `spawnInMs = duración − fade − lead`.
- `spawnIncoming` abre la entrante (prefetch si existe; **atempo en sus argumentos FFmpeg**) y la prebúffa en el mezclador (todavía inaudible).
- `beginMixFade` arranca la envolvente; el mezclador mide el cruce **por nº de frames** (no por reloj).
- `finishTransition` (evento `mixdone`) hace el libro: `current = B`, `positionBaseMs = −incomingStartMs`, historia, re-encolado de A si `loop=queue`, `djFill`, `queue.procs = mixer.procs()`, rearma y persistencia.
- **Cancelación** (`cancelTransition`) en: `/skip`, `/stop`, `jumpTo`, `removeAt`, `clearUpcoming`, `shuffle`, `playNext`, `setLoop('track')`, volumen (`restart`) y `setDjMode(off)`. Si el cruce está a medias, la saliente **recupera** su nivel en ~80 ms (`recover`), se mata la entrante y no hay avance de cola.
- `teardownMix` (idempotente) se invoca en `destroyQueue`, `onTrackEnd` y al construir un recurso nuevo.

### 5. Configuración (`.env`, v1)
| Variable | Defecto | Rango / valores |
|---|---|---|
| `TRANSITIONS` | `true` | `false` desactiva todo (corte seco) |
| `TRANSITION_FADE_MS` | 6000 | 1000–15000 |
| `TRANSITION_LEAD_MS` | 3000 | 500–10000 |
| `TRANSITION_STYLE` | `auto` | `auto` (rota bass → crossfade → echo), `crossfade`, `bass`, `echo` |
| `BPM_DETECT_SECONDS` | 15 | 5–30 |

## Consecuencias
**Positivas**
- Cruces reales sin riesgo de silencio: A nunca para de sonar y cualquier fallo cae a corte seco.
- BPM empatado por construcción; sin dependencias nuevas (FFT y DSP hechos a mano en `lib/filters.js` y `lib/bpm.js`).
- Sin cambios de comandos → no hace falta volver a hacer deploy.

**Negativas / a recordar**
- **Solo modo DJ y solo con BPM fiable**: sin detector no hay cruce (decisión deliberada: mejor un corte limpio que un cruce desafinado).
- Coste de CPU: FFmpeg de la entrante + mezclado JS ~ por cruce; se analizan `BPM_DETECT_SECONDS` por pista (cacheado).
- **Pendiente de prueba en vivo** (tests con mocks y streams simulados; la voz real de Discord es la compuerta que falta).
- El ajuste por `atempo` altera el tono (sin *time-stretch* de calidad). Si más adelante se quiere conservar tono, haría falta `rubberband` (FFmpeg con el filtro) → nueva dependencia/soporte.

## Alternativas descartadas
- **F5 · `amix` de FFmpeg**: dos procesos y un traspaso de recursos en el punto de corte → cualquier desfase se oye como click o silencio. Se descartó por la sincronía (F4' la elimina).
- **Corte seco sin solape** (estado actual): lo que se quiere superar.
- **Sin emparejar BPM**: contradice la petición explícita del usuario.
- **Mashups / mezclar dos pistas enteras**: descartados por el usuario por ahora.

## Relacionado
`[[ADR-013 Modo DJ sin locución]]` · `[[lib - transition]]` · `[[lib - bpm]]` · `[[lib - filters]]` · `[[lib - player]]` · `[[lib - ytdlp]]` · `[[Variables de entorno]]`
