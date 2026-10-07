# MEMORY.md — Memoria viva del proyecto
> Léelo AL EMPEZAR. ACTUALÍZALO al terminar cada sesión o cambio relevante. **Máx. 60 líneas** (si te pasas, condensa).
> Última actualización: 2026-10-07 · Docs completas: `vault/00 - Inicio.md` (Obsidian) · README = portada del repo

## Estado
- Bot de música Discord: discord.js 14.27 + @discordjs/voice 0.19.2 + yt-dlp. Corre en el PC del usuario (Windows).
- **Node >= 22.12** (lo exige @discordjs/voice; CI y `engines` alineados).
- 21 comandos · 78 tests · lint y prettier limpios · **es repo git** (commit inicial `9c27103`; CI sin ejecutar: falta remoto).
- Hecho: Fases 1-5 (robustez, módulos, funciones, fiabilidad, calidad) + A (persistencia/reanudar) + B (autoplay) + **D (UX)**.
- Pendiente, en este orden: **C** (filtros + seek) → **E** (Docker/PM2) → **F** (i18n, letras).

## Decisiones acordadas con el usuario
- Persistencia JSON atómico en `.data/` (no SQLite). Docker al final. Autoplay opt-in (off por defecto).
- Rol DJ opcional: con rol configurado y 2+ oyentes, solo DJ usa `stop/skip/volume/clear/loop` (flag `djOnly`; `filter` al llegar en Fase C).
- Filtros: menú `/filter` + botón en el panel, un filtro a la vez. Dependencias nuevas OK si aportan valor.

## Gotchas críticos
- **DAVE (E2EE de voz) obligatorio desde mar-2026**: voice >= 0.19 + @snazzah/davey. Con 0.18 el bot entra y suena mudo.
- No usar `StreamType.Arbitrary` ni `-analyzeduration 0` (FFmpeg fallaba al azar → "Broken pipe" en yt-dlp).
- YouTube da 403 intermitente (~10%): `openStream` reintenta x3. Pista que falla del todo se salta (3 seguidas paran la cola).
- Una sola instancia (`.bot.lock`); dos instancias → error 10062 "Unknown interaction".
- Todo cambio de cola: invalidar prefetch (`closePrefetch`) y llamar `persistQueues()`. `current` nunca va en `songs`.
- Apagar con `saveAndDestroyAll()`, NUNCA `destroyAll()` · `persistGuild` FUSIONA en guilds.json (ahí vive `djRoleId`).
- Volumen/`skipto 1` reabren la pista con `queue.restart={seekMs}`; no hacer `player.stop()` a pelo (= fin de pista).
- Posición real = `positionBaseMs + playbackDuration` (`currentPositionMs`). Añadir/quitar comandos → `npm run deploy`.
- **Componentes por prefijo**: `music:*` → `lib/ui`; si no, el prefijo es un comando y se llama su `handleButton`/`handleSelect` (`queue:<página>`, `play:select:<userId>`).
- Voto-skip: con <3 oyentes salta directo; con 3+ exige mayoría (`registerSkipVote`); los votos caducan al cambiar de pista.
- `/help` y `/status` no exigen canal de voz (`allowOutsideVoice`); el resto de comandos sí.
- Windows: `Stop-Process`/`taskkill` no ejecutan el apagado; solo Ctrl+C guarda al instante.

## Deuda técnica / bugs conocidos (detalle: vault/08 - Proyecto/Deuda técnica.md)
- Una URL con `list=` siempre es playlist (incluidas mixes `RD...`); `/playnext` no ofrece selector.
- `PLAY_COOLDOWN_MS=0` y `RESUME_MAX_AGE_H=0` valen el defecto (`parseInt(..) || def`).
- En slash no se comprueba estar en el MISMO canal que el bot (los botones sí); `/queue`, `/history`... exigen voz.
- `loop: queue` + autoplay sin probar juntos. En tests los logs pueden pausarse ~1 s (console.log síncrono a pipe en Windows).

## Fase D entregada el 2026-10-07 (con tests)
- `/help` y `/status` · `/queue` paginado con botones · selector de 5 resultados en `/play` · carátulas + mención real
  de quien la pidió · rol DJ aplicado (`lib/dj.js`) · botones con comprobación de canal de voz · voto-skip ·
  **`/help` con detalle** (`comando:<nombre>`: argumentos, requisitos y ejemplos, con autocompletado).

## Verificado en vivo vs solo en tests
- En vivo: `/play` con voz real (logs post-DAVE), arranque, deploy, 2ª instancia bloqueada, lock obsoleto.
- Solo tests/mocks: panel y botones, biblioteca, reanudación, autoplay, prefetch, cola inerte, `/queue` paginado,
  selector de `/play`, rol DJ, voto-skip y `/volume` (todo lo que implique voz real de Discord).

## Próximo paso
1. Probar en Discord la Fase D: selector de `/play`, `/queue` paginado, `/status`, rol DJ con 2 oyentes y voto-skip;
   también Ctrl+C + reinicio con gente en el canal y autoplay.
2. Empezar Fase C: `lib/filters.js` (bassboost, nightcore, 8d...), menú `/filter` + botón y `/seek`.

## Mantenimiento
- Tras cambiar código: `npm test && npm run lint && npx prettier --check "**/*.js"`; actualiza este archivo y el vault.
