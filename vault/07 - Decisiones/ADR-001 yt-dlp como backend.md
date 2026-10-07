---
tags: [adr]
status: aceptada
date: 2026-10-06
updated: 2026-10-07
---

# ADR-001 · `yt-dlp` como backend de extracción

**Estado:** aceptada

## Contexto
El proyecto empezó con `@distube/ytdl-core` (descarga) y `yt-search` (búsqueda). Las librerías JS que imitan a YouTube se rompen con frecuencia cuando YouTube cambia. El primer código ya había migrado a lanzar el binario `yt-dlp` para el stream, pero seguía usando las dos librerías para validar URLs y buscar, con **dos extracciones por canción** (`--get-title` + descarga).

## Decisión
Toda la interacción con YouTube pasa por el binario **`yt-dlp`**, encapsulada en `lib/ytdlp.js`:
- Búsqueda y metadatos en **una sola llamada** (`--print` con `ytsearch1:` o la URL).
- Playlists con `--flat-playlist`; relacionadas con la mix `list=RD<id>`.
- Stream de audio con `-o -` a la salida estándar.
- Autocompletado con la API pública de sugerencias de YouTube (HTTP, ~160 ms), porque yt-dlp tarda demasiado para el límite de 3 s del autocompletado de Discord.
Se eliminaron `@distube/ytdl-core` y `yt-search`.

## Consecuencias
**Positivas**
- yt-dlp se actualiza con frecuencia y reacciona rápido a los cambios de YouTube.
- Menos latencia y menos peticiones (una extracción en vez de dos) → menos 403.
- 73 paquetes menos; de 4 vulnerabilidades altas a 0.
- Un único módulo que conocer ([[lib - ytdlp]]).

**Negativas**
- Dependencia de un **binario externo** en el `PATH` (hay que instalarlo y mantenerlo al día).
- Cada resolución lanza un proceso (~2–5 s).

## Alternativas descartadas
- Mantener `ytdl-core`/`play-dl`: se rompen a menudo.
- Usar yt-dlp como librería (Python): innecesario; el binario basta.

Relacionado: [[ADR-003 Reintentos ante 403]] · [[Stack y dependencias]] · [[Solución de problemas]]
