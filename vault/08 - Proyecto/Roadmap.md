---
tags: [proyecto, roadmap]
updated: 2026-10-07
---

# Roadmap

Orden acordado con el usuario: **~~D~~ → C → E → F**. La **Fase D está entregada** (2026-10-07); queda pendiente de prueba en Discord.

## Primero (antes de nuevas funciones)
1. **Probar en Discord lo que solo está probado con tests/mocks** (⏳): reanudar tras Ctrl+C, autoplay, `/volume` (reinicio en la misma posición), panel y botones, `/playlist`, `/fav`, `/settings`, y ahora también selector de `/play`, `/queue` paginado, rol DJ, voto-skip y `/status`.
2. ~~**Arreglar la cola inerte tras restaurar**~~ ✅ — `ensurePlaying` siempre con guarda `!queue.loading`, `stopAndAdvance`, `/resume` y `restoreQueues` con canales → [[Deuda técnica]].
3. ~~`git init` y primer commit~~ ✅ (`9c27103`); **comprobar el CI** pendiente: hace falta un remoto (GitHub) → [[Calidad y CI]].

## Fase D — Experiencia de usuario ✅ (2026-10-07)
| # | Mejora | Resultado |
|---|---|---|
| D.1 | **Selector de resultados en `/play`** | `search(query, 5)` en [[lib - ytdlp]] + `StringSelectMenu` con TTL de 5 min (`pendingSelects`); URLs y resultados únicos van directos |
| D.2 | **`/queue` paginado** | 10 por página, botones `queue:<página>`, `handleButton` en el propio comando → [[ADR-010 Componentes por prefijo]] |
| D.3 | **Rol DJ real** | `lib/dj.js` + flag `djOnly` en `stop`, `skip`, `volume`, `clear`, `loop` y en las acciones fuertes del panel → [[ADR-011 Rol DJ y voto-skip]] |
| D.4 | **Carátulas** | `thumbnail` en `resolve`/`search`; panel y `/nowplaying` |
| D.5 | **Voto-skip** | `registerSkipVote`: <3 directo, 3+ mayoría; votos caducan al cambiar de pista |
| D.6 | **`/status`** | Latencia, uptime, servidores, cola, versiones de bot/Node/yt-dlp |
| + | Extras | Mención real (`<@id>` en campo), botones con comprobación de canal de voz, `/help` |

## Fase C — Filtros de audio y seek
- `lib/filters.js`: mapa filtro → cadena `-af` de FFmpeg: `bassboost`, `nightcore`, `vaporwave`, `8d`, `karaoke`, `treble`, `loudnorm`.
- `/filter`: **menú** `StringSelectMenu` + botón en el panel; **un filtro activo a la vez** (más simple y predecible).
- `resourceFromOpened(opened, { volume, seekMs, filterChain })`: con filtro, forzar FFmpeg PCM. Reutiliza el mecanismo `restart` ([[Comandos de audio]]) para reabrir la pista en su posición al cambiar de filtro.
- `/seek <tiempo>` con `-ss`.
- Más adelante: normalización y *crossfade*.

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
| Rol DJ | Opcional; restringe solo con 2+ oyentes y rol configurado |
| Docker | Al final |
| Dependencias | Se aceptan nuevas si aportan valor real |

Ver: [[Deuda técnica]] · [[Historial de fases]]
