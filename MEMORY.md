# MEMORY.md — Memoria viva del proyecto
> Léelo AL EMPEZAR. ACTUALÍZALO al terminar cada sesión o cambio relevante. **Máx. 60 líneas** (si te pasas, condensa).
> Última actualización: 2026-10-22 · Docs completas: `vault/00 - Inicio.md` (Obsidian) · README = portada del repo

## Estado
- Bot de música Discord: discord.js 14.27 + @discordjs/voice 0.19.2 + yt-dlp. Corre en el PC del usuario (Windows).
- **Node >= 22.12** (lo exige @discordjs/voice; CI y `engines` alineados).
- 22 comandos · 119 tests · lint y prettier limpios · **es repo git** (commit inicial `9c27103`; CI sin ejecutar: falta remoto).
- Hecho: Fases 1-5 + A (persistencia) + B (autoplay) + D (UX) + **`/djmode`** (2026-10-21) +
  **transiciones de DJ** (2026-10-22: cruces solapados con BPM empatado, solo djMode, config por `.env`).
- Pendiente, en este orden: **probar en vivo** (djMode + cruces) → **C** (filtros + seek) → **E** (Docker/PM2) → **F**.

## Decisiones acordadas con el usuario
- Persistencia JSON atómico en `.data/` (no SQLite). Docker al final. Autoplay opt-in (off por defecto).
- Rol DJ opcional: con rol configurado y 2+ oyentes, solo DJ usa `stop/skip/volume/clear/loop` (`djOnly`).
- Filtros: menú `/filter` + botón en el panel, un filtro a la vez. Dependencias nuevas OK si aportan valor.
- **Skip sin votación** (2026-10-10): `/skip` y el botón ⏭️ saltan directo (voto-skip retirado).
- **`/djmode` = sesión DJ** (2026-10-21): biblioteca + relacionadas de yt-dlp, **sin locución** → ADR-013.
- **Transiciones** (2026-10-22): «2A» solapadas y **BPM empatado obligatorio** («el bot debe empatarlas primero»);
  mashups descartados por ahora; v1 solo en djMode y por `.env` (sin comando nuevo → sin deploy) → ADR-014.

## Gotchas críticos
- **DAVE (E2EE de voz) obligatorio desde mar-2026**: voice >= 0.19 + @snazzah/davey. Con 0.18 suena mudo.
- No usar `StreamType.Arbitrary` ni `-analyzeduration 0` (FFmpeg fallaba al azar → "Broken pipe").
- YouTube da 403 intermitente (~10%): `openStream` reintenta x3; 3 fallos seguidos paran la cola.
- Una sola instancia (`.bot.lock`); dos instancias → error 10062 "Unknown interaction".
- Todo cambio de cola: `closePrefetch` + `persistQueues()`. `current` nunca va en `songs`.
- Apagar con `saveAndDestroyAll()`, NUNCA `destroyAll()` · `persistGuild` FUSIONA en guilds.json (ahí vive `djRoleId`).
- Volumen/`skipto 1` reabren con `queue.restart={seekMs}`; no `player.stop()` a pelo (= fin de pista).
- Posición real = `positionBaseMs + playbackDuration`; con cruce en marcha, `positionBaseMs = -incomingStartMs`.
- **Mezclador de cruces** (`lib/transition.js`): leer fuentes con `read()` **sin tamaño** (con `read(n)` el fifo se queda
  sin reponer) · `createAudioResource(out, {inputType: Raw})` ya monta el Opus encoder · consumir `out` como el player
  (bucle de `read()`, **no** eventos `data`) · retirar la saliente **antes** de emitir `mixdone` (o `queue.procs` arrastra el proc muerto).
- **Todo cambio sobre `songs[0]`/la actual cancela el cruce** (`cancelTransition`): skip, stop, jumpTo, removeAt,
  clear, shuffle, playnext, `loop=track`, volumen y `djmode off` → la saliente recupera su nivel (~80 ms).
- Sin BPM fiable de las dos pistas → **no se arma** (corte seco). `atempo` solo a la entrante; ratio recortado 0.75–1.33.
- Añadir/quitar comandos → `npm run deploy` (los cruces no añadieron ninguno).
- **Componentes por prefijo**: `music:*` → `lib/ui`; si no, el prefijo es el comando y se llama su `handleButton`/`handleSelect`.
- `/skip` y ⏭️ saltan **directo** · `/help` y `/status` no exigen canal de voz (el resto sí) · Windows: solo Ctrl+C guarda.

## Deuda técnica / bugs conocidos (detalle: vault/08 - Proyecto/Deuda técnica.md)
- Una URL con `list=` siempre es playlist; `/playnext` no ofrece selector.
- `parseInt(x) || defecto`: un `0` explícito vale el defecto (`PLAY_COOLDOWN_MS`, `RESUME_MAX_AGE_H`, `TRANSITION_*`).
- Slash sin comprobar mismo canal que el bot (los botones sí); `/queue`, `/history`... exigen voz.
- Cruces sin ajuste por servidor (solo `.env`); `/settings djmode` y filtros de la Fase C pendientes.
- `loop: queue` + autoplay sin probar juntos. En tests los logs pueden pausarse ~1 s (Windows).

## Verificado en vivo vs solo en tests
- En vivo: `/play` con voz real, arranque, deploy, 2ª instancia bloqueada, lock obsoleto.
- Solo tests/mocks: panel y botones, biblioteca, reanudación, autoplay, prefetch, cola inerte, `/queue` paginado,
  selector de `/play`, rol DJ, `/volume`, `/djmode` y **cruces de DJ/BPM** (falta la voz real).

## Próximo paso
1. Probar en Discord el **modo DJ y los cruces**: `/djmode on`, oír el emparejamiento de BPM y los estilos,
   y forzar `/skip`, `/stop` y `/volume` a mitad de cruce.
2. Empezar Fase C: ampliar `lib/filters.js` con el mapa `-af` (bassboost, nightcore...), menú `/filter` y `/seek`.
   (Docker/PM2 al final; i18n/letras después.)

## Mantenimiento
- Tras cambiar código: `npm test && npm run lint && npx prettier --check "**/*.js"`; actualiza este archivo y el vault.
