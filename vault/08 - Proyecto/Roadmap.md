---
tags: [proyecto, roadmap]
updated: 2026-10-07
---

# Roadmap

Orden acordado con el usuario: **D → C → E → F**. Antes de empezar D conviene cerrar los puntos 1–2 de «Primero».

## Primero (antes de nuevas funciones)
1. **Probar en Discord lo que solo está probado con tests/mocks**: reanudar tras Ctrl+C, autoplay, `/volume` (reinicio en la misma posición), panel y botones, `/playlist`, `/fav`, `/settings`.
2. **Arreglar la cola inerte tras restaurar** sin reproducir: llamar a `ensurePlaying` siempre en `/play`, `/playnext`, `/playlist load`, `/fav play`, con la guarda `!queue.loading` dentro de `ensurePlaying` para evitar cargas dobles. → [[Deuda técnica]]
3. `git init`, primer commit y comprobar el CI.

## Fase D — Experiencia de usuario
| # | Mejora | Notas |
|---|---|---|
| D.1 | **Selector de resultados en `/play`** | Mostrar los 5 mejores en un `StringSelectMenu` (hoy se coge el primero). Nueva `search(query, n)` en [[lib - ytdlp]] |
| D.2 | **`/queue` paginado** | Botones ⬅️➡️, 10 por página. Arregla el fallo de >2000 caracteres |
| D.3 | **Rol DJ real** | Aplicar `djRoleId`: con rol configurado y 2+ oyentes, solo DJ usa `stop`, `skip`, `volume`, `clear`, `loop`, `filter`. Sin rol → todos pueden. También en los botones |
| D.4 | **Carátulas** | Capturar `thumbnail` en `resolve`; mostrarla en el panel y `/nowplaying` |
| D.5 | **Voto-skip** | Con ≥ 3 oyentes, votar para saltar |
| D.6 | **`/status`** | Latencia, uptime, servidores, canciones en cola, versión de yt-dlp |
Además: mostrar la **mención** de quien pidió la canción, y que los botones comprueben el canal de voz.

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
