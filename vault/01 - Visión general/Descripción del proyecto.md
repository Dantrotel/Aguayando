---
tags: [vision]
aliases: [Qué es]
updated: 2026-10-21
---

# Descripción del proyecto

Bot de **música para Discord** escrito en Node.js. Reproduce audio de YouTube en canales de voz, con cola por servidor, panel de botones, playlists guardadas, favoritos, autoplay, modo DJ y reanudación tras reinicios.

## Qué lo caracteriza
- **Extracción con `yt-dlp`**, no con librerías JS de YouTube que se rompen a menudo → [[ADR-001 yt-dlp como backend]].
- **Reproducción Opus directa** (sin FFmpeg) en el caso común → [[ADR-002 Opus directo sin FFmpeg]].
- **Cifrado E2EE de voz (DAVE)** soportado, obligatorio en Discord desde marzo 2026 → [[ADR-008 DAVE y voice 0.19]].
- **Estado persistente** en JSON atómico → [[ADR-004 Persistencia JSON atómica]].
- **Robusto**: reintentos ante 403, reconexión de voz, candado de instancia única, apagado ordenado.

## Qué puede hacer el usuario final
- Pedir canciones por nombre o URL, con autocompletado y soporte de playlists de YouTube; al buscar, **elige entre los mejores resultados** en un menú.
- Controlar la cola (saltar, mezclar, quitar, repetir, volumen) por comandos o botones, con `/queue` **paginado**.
- Ver carátulas y la **mención** de quien pidió cada canción; consultar el estado del bot con `/status`.
- Convivir: **rol DJ** opcional (con 2+ oyentes, los comandos fuertes son de DJ) y salto **directo** sin votación (se probó un voto-skip y se retiró → [[ADR-012 Salto directo sin votación]]).
- Guardar playlists y favoritos propios.
- Activar una radio infinita ([[ADR-006 Autoplay opt-in]]).
- Poner el **modo DJ** (`/djmode`): una sesión infinita personalizada que mezcla tus favoritos, playlists e historial con descubrimientos de YouTube y mantiene la cola llena sola ([[ADR-013 Modo DJ sin locución]]).
- Reiniciar el bot y que la música continúe donde estaba ([[Persistencia y reanudación]]).

## Alcance actual y límites
- Una sola fuente: **YouTube**. Spotify/SoundCloud no están implementados ([[Roadmap]]).
- Un proceso, un host. No hay sharding ni base de datos externa.
- Pensado para uso en **pocos servidores** (estado en memoria + JSON).

## Enlaces
[[Stack y dependencias]] · [[Mapa de módulos]] · [[Referencia de comandos]] · [[Roadmap]]
