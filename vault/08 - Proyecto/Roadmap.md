---
tags: [proyecto, roadmap]
updated: 2026-10-22
---

# Roadmap

Orden acordado con el usuario: **~~D~~ → C → E → F**. La **Fase D está entregada** (2026-10-07); fuera de orden y también acordados con el usuario: **modo DJ** (2026-10-21) y **transiciones de DJ** (2026-10-22). Quedan pendientes de prueba en Discord.

## Primero (antes de nuevas funciones)
1. **Probar en Discord lo que solo está probado con tests/mocks** (⏳): reanudar tras Ctrl+C, autoplay, `/volume` (reinicio en la misma posición), panel y botones, `/playlist`, `/fav`, `/settings`, selector de `/play`, `/queue` paginado, rol DJ, `/skip`, `/status`, el **`/djmode`** y sobre todo los **cruces de DJ** (voz real, `atempo` audible, cancelaciones y CPU).
2. ~~**Arreglar la cola inerte tras restaurar**~~ ✅ — `ensurePlaying` siempre con guarda `!queue.loading`, `stopAndAdvance`, `/resume` y `restoreQueues` con canales → [[Deuda técnica]].
3. ~~`git init` y primer commit~~ ✅ (`9c27103`); **comprobar el CI** pendiente: hace falta un remoto (GitHub) → [[Calidad y CI]].

## Fase D — Experiencia de usuario ✅ (2026-10-07)
| # | Mejora | Resultado |
|---|---|---|
| D.1 | **Selector de resultados en `/play`** | `search(query, 5)` en [[lib - ytdlp]] + `StringSelectMenu` con TTL de 5 min (`pendingSelects`); URLs y resultados únicos van directos |
| D.2 | **`/queue` paginado** | 10 por página, botones `queue:<página>`, `handleButton` en el propio comando → [[ADR-010 Componentes por prefijo]] |
| D.3 | **Rol DJ real** | `lib/dj.js` + flag `djOnly` en `stop`, `skip`, `volume`, `clear`, `loop` y en las acciones fuertes del panel → [[ADR-011 Rol DJ y voto-skip]] |
| D.4 | **Carátulas** | `thumbnail` en `resolve`/`search`; panel y `/nowplaying` |
| D.5 | **Voto-skip** | ~~`registerSkipVote`: <3 directo, 3+ mayoría~~ → **retirado 2026-10-10**: salto directo → [[ADR-012 Salto directo sin votación]] |
| D.6 | **`/status`** | Latencia, uptime, servidores, cola, versiones de bot/Node/yt-dlp |
| + | Extras | Mención real (`<@id>` en campo), botones con comprobación de canal de voz, `/help` |

## Modo DJ — sesión infinita personalizada ✅ (2026-10-21)
Comando **`/djmode`** (el 22.º), fuera del orden de fases pero acordado con el usuario:
| Pieza | Detalle |
|---|---|
| Curación | `lib/djmode.js`: bloques de 6 (favoritos + playlists + relacionadas de yt-dlp), sin repetir cola/historial/sesión |
| Relleno | Proactivo en `onTrackEnd` con **≤ 2** en espera (`djFill`); **precede al autoplay** |
| Persistencia | `djMode`/`djUserId` en `guilds.json` + `djPicked` en `queues.json` |
| Alcance | **Sin locución ni comentarios** (decisión del usuario) → [[ADR-013 Modo DJ sin locución]] |

Tests: `test/djmode.test.js` (+14 → 91). Solo con mocks: **pendiente de probar en Discord**. No altera el orden C → E → F.

## Transiciones de DJ ✅ (2026-10-22)
Cruces **solapados** con la **BPM de la entrante empatada** al de la saliente, solo dentro del modo DJ (fuera de orden, acordado con el usuario) → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]:
| Pieza | Detalle |
|---|---|
| Mezclador | `lib/transition.js` (`PcmMix`): F4' en Node — la saliente no se interrumpe; `crossfade` / `bass` / `echo` medidos por frames |
| Tempo | `lib/filters.js` (`atempoChain`, ratio 0.75–1.33) aplicado **solo a la entrante** |
| BPM | `lib/bpm.js`: FFT + autocorrelación, registro `[90, 180)`, caché por URL; sin BPM fiable → **corte seco** |
| Ciclo | Armado en `playCurrent`, cancelaciones en `/skip` `/stop` volumen `loop=track` `playnext`… y `/djmode off` |
| Config | Solo `.env` (`TRANSITIONS`, `TRANSITION_FADE_MS`, `TRANSITION_LEAD_MS`, `TRANSITION_STYLE`, `BPM_DETECT_SECONDS`) → sin `npm run deploy` |
| Descartado | Mashups/mezclas («olvídalos por ahora»); ajuste por servidor de los cruces (mejora futura) |

Tests: `filters`, `bpm`, `transition` (+28 → **119**). Solo con mocks: **pendiente de probar en Discord**.

## Fase C — Filtros de audio y seek
- `lib/filters.js` **ya existe** (2026-10-22) pero con el DSP de los **transiciones** ([[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]): `atempoChain`, envolventes, biquads y eco. La Fase C debe **ampliarlo** con el mapa filtro → cadena `-af` de FFmpeg: `bassboost`, `nightcore`, `vaporwave`, `8d`, `karaoke`, `treble`, `loudnorm` (nombre de archivo a valorar para no mezclar chicharrón con fritos).
- `/filter`: **menú** `StringSelectMenu` + botón en el panel; **un filtro activo a la vez** (más simple y predecible).
- `resourceFromOpened(opened, { volume, seekMs, filterChain })`: con filtro, forzar FFmpeg PCM. Reutiliza el mecanismo `restart` ([[Comandos de audio]]) para reabrir la pista en su posición al cambiar de filtro.
- `/seek <tiempo>` con `-ss`.
- ~~Cruces~~: ya están, pero **solo en el modo DJ** (2026-10-22); llevarlos a `/filter` o a todo el reproducción es trabajo de esta fase si se decide.

## Fase E — Despliegue
Se deja **para el final** (hoy se ejecuta en el PC). Cuando se suba a un servidor:
- `Dockerfile` (`node:22-slim` + yt-dlp + ffmpeg, usuario no root), `docker-compose.yml` (volúmenes de `.data/` y cookies, `restart: unless-stopped`), `.dockerignore`.
- Alternativa: `ecosystem.config.js` de PM2.
- Logs JSON estructurados con rotación (`LOG_FORMAT`).
Ver [[Ejecución y despliegue]].

## Fase F — Extras y calidad
- Más tests: comandos (`execute`), integración, cobertura.
- **i18n** español/inglés (`lib/i18n.js`).
- `/lyrics`.
- Más fuentes: Spotify (metadatos + búsqueda en YouTube), SoundCloud, radio en directo, archivos locales.
- Límites por usuario de playlists/favoritos.
- TypeScript (solo si se decide mantenerlo a largo plazo).
- Panel web (muy ambicioso).

## Decisiones ya tomadas (no reabrir sin motivo)
| Tema | Decisión |
|---|---|
| Persistencia | JSON atómico, no SQLite ([[ADR-004 Persistencia JSON atómica]]) |
| Filtros | Menú `/filter` + botón; uno a la vez |
| Autoplay | Opt-in, apagado por defecto ([[ADR-006 Autoplay opt-in]]) |
| Modo DJ | `/djmode`: biblioteca + YouTube, **sin locución**; manda sobre el autoplay ([[ADR-013 Modo DJ sin locución]]) |
| Transiciones | Cruces solapados con **BPM empatado**, solo en modo DJ y por `.env`; sin BPM fiable no hay cruce ([[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]) |
| Rol DJ | Opcional; restringe solo con 2+ oyentes y rol configurado |
| Salto | **Directo, sin votación** (el voto-skip se probó y se retiró) → [[ADR-012 Salto directo sin votación]] |
| Docker | Al final |
| Dependencias | Se aceptan nuevas si aportan valor real |

Ver: [[Deuda técnica]] · [[Historial de fases]]
