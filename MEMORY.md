# MEMORY.md — Memoria viva del proyecto
> Léelo AL EMPEZAR. ACTUALÍZALO al terminar cada sesión o cambio relevante. **Máx. 60 líneas** (si te pasas, condensa).
> Última actualización: 2026-10-07 · Docs completas: `vault/00 - Inicio.md` (Obsidian) · README = portada del repo

## Estado
- Bot de música Discord: discord.js 14.27 + @discordjs/voice 0.19.2 + yt-dlp. Corre en el PC del usuario (Windows).
- **Node >= 22.12** (lo exige @discordjs/voice; CI y `engines` alineados).
- 20 comandos · 49 tests · lint y prettier limpios · NO es repo git todavía (CI sin ejecutar nunca).
- Hecho: Fases 1-5 (robustez, módulos, funciones, fiabilidad, calidad) + A (persistencia/reanudar) + B (autoplay).
- Pendiente, en este orden: **D** (UX + /status) → **C** (filtros + seek) → **E** (Docker/PM2) → **F** (i18n, letras).

## Decisiones acordadas con el usuario
- Persistencia JSON atómico en `.data/` (no SQLite). Docker al final. Autoplay opt-in (off por defecto).
- Rol DJ opcional: con rol configurado y 2+ oyentes, solo DJ usa comandos fuertes (stop/skip/volume/clear/loop/filter).
- Filtros: menú `/filter` + botón en el panel, un filtro a la vez. Dependencias nuevas OK si aportan valor.

## Gotchas críticos
- **DAVE (E2EE de voz) obligatorio desde mar-2026**: voice >= 0.19 + @snazzah/davey. Con 0.18 el bot entra y suena mudo.
- No usar `StreamType.Arbitrary` ni `-analyzeduration 0` (FFmpeg fallaba al azar → "Broken pipe" en yt-dlp).
- YouTube da 403 intermitente (~10%): `openStream` reintenta x3. Pista que falla del todo se salta (3 seguidas paran la cola).
- Una sola instancia (`.bot.lock`); dos instancias → error 10062 "Unknown interaction".
- Todo cambio de cola: invalidar prefetch (`closePrefetch`) y llamar `persistQueues()`. `current` nunca va en `songs`.
- Apagar con `saveAndDestroyAll()`, NUNCA `destroyAll()` (persiste tras vaciar y borra queues.json).
- `persistGuild` FUSIONA en guilds.json (settings.js guarda ahí `djRoleId`); no reemplazar el objeto.
- Volumen/`skipto 1` reabren la pista con `queue.restart={seekMs}`; no hacer `player.stop()` a pelo (= fin de pista).
- Posición real = `positionBaseMs + playbackDuration` (`currentPositionMs`). Añadir/quitar comandos → `npm run deploy`.
- Windows: `Stop-Process`/`taskkill` no ejecutan el apagado; solo Ctrl+C guarda al instante.
- `/help` NO exige canal de voz (`allowOutsideVoice`); todos los demás comandos sí.

## Deuda técnica / bugs conocidos (detalle: vault/08 - Proyecto/Deuda técnica.md)
- `/settings dj` guarda el rol pero **ningún comando lo aplica** aún (Fase D). Botones sin comprobar canal de voz.
- `/queue` sin paginar: con colas largas supera 2000 caracteres y falla. URL con `list=` siempre es playlist.
- `PLAY_COOLDOWN_MS=0` y `RESUME_MAX_AGE_H=0` valen el defecto (`parseInt(..) || def`). Footer muestra ID crudo.
- `loop: queue` + autoplay sin probar juntos. En tests los logs pueden pausarse ~1 s: es `console.log` síncrono
  a pipe en Windows (no es yt-dlp real).

## Corregido el 2026-10-07 (con test de regresión)
- Ctrl+C borraba queues.json · `persistGuild` borraba djRoleId · `failStreak` no consecutivo · `/volume` saltaba
  la canción · `/skipto 1` saltaba en vez de reiniciar · positionMs sin seek · CI en Node 20.
- **Cola inerte restaurada**: `/play`, `/playnext`, `/playlist load`, `/fav play` llaman siempre a `ensurePlaying`
  (guarda `queue.loading`); `skip`/`removeAt(1)`/`jumpTo(n>1)` avanzan con `stopAndAdvance` y `jumpTo(1)` la
  arranca; `/resume` arranca la cola detenida y `/pause` responde honesto; `restoreQueues` conserva
  `channel`/`textChannel` y `serializeQueue` no pierde `voiceChannelId`.

## Verificado en vivo vs solo en tests
- En vivo: `/play` con voz real (logs post-DAVE), arranque, deploy, 2ª instancia bloqueada, lock obsoleto.
- Solo tests/mocks: panel y botones, autocompletado, /playlist, /fav, /settings, reanudación, autoplay, prefetch,
  `/volume` corregido, apagado con Ctrl+C y cola inerte restaurada (todo lo que implique voz real de Discord).

## Próximo paso
1. Probar en Discord lo "solo tests": Ctrl+C + reinicio con gente en el canal, `/volume`, autoplay y **cola
   inerte** (arrancar el bot con cola guardada y nadie en el canal; luego `/play`, `/skip`, `/resume`).
2. `git init` + comprobar CI; luego Fase D (selector en /play, /queue paginado, rol DJ, /status).

## Mantenimiento
- Tras cambiar código: `npm test && npm run lint && npx prettier --check "**/*.js"`; actualiza este archivo y el vault.
