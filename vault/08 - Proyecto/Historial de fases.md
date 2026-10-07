---
tags: [proyecto, historial]
updated: 2026-10-07
---

# Historial de fases

Cronología de lo construido. Todo ocurrió entre el 2026-10-06 y el 2026-10-07. Detalle de la jornada en [[2026-10-07 Sesión inicial]].

## Punto de partida
Bot mínimo con 6 comandos (`play`, `skip`, `pause`, `resume`, `stop`, `queue`), `@distube/ytdl-core` + `yt-search` para metadatos y `yt-dlp` para el stream, y todo el código en `index.js` y `player.js`.

## Resolución de incidencias iniciales
| Síntoma | Causa | Resolución |
|---|---|---|
| `Broken pipe` y sin audio | FFmpeg con `-analyzeduration 0` moría al azar | [[ADR-002 Opus directo sin FFmpeg]] |
| «yt-dlp no devolvió audio» | 403 intermitente de YouTube | [[ADR-003 Reintentos ante 403]] |
| `10062 Unknown interaction` | Dos instancias del bot | [[ADR-007 Candado de instancia única]] |
| Entra al canal pero «sigue sin sonar» | Falta DAVE (E2EE) | [[ADR-008 DAVE y voice 0.19]] |

## Fases
### Fase 1 — Robustez de voz y proceso
Reconexión de voz, auto-desconexión por inactividad (30 s) y canal vacío (15 s), candado de instancia única, apagado ordenado (`SIGINT`/`SIGTERM`), validación de `.env` y de los binarios. → [[Ciclo de vida de la voz]]

### Fase 2 — Arquitectura modular
Estructura `commands/` + `lib/` + `events/`, carga dinámica de comandos, `lib/ytdlp.js` unificando búsqueda y metadatos en **una** llamada, logger, `.env.example`. Retirada de `ytdl-core` y `yt-search` (−73 paquetes, 4 → 0 vulnerabilidades). → [[ADR-001 yt-dlp como backend]]

### Fase 3 — Funciones de usuario
De 6 a **15 comandos**: `nowplaying`, `volume`, `loop`, `shuffle`, `remove`, `clear`, `playnext`, `skipto`, `history`. Playlists de YouTube (máx. 50), autocompletado y **panel con botones**. Refactor de la cola a `current` + `songs` → [[ADR-005 Cola con current y songs]].

### Fase 4 — Fiabilidad
**Prefetch** de la siguiente pista, salto automático de pistas rotas, límites (`MAX_QUEUE_SIZE`, `MAX_SONG_DURATION`), cooldown de `/play`, cookies y proxy opcionales para yt-dlp.

### Fase 5 — Calidad
Tests con `node:test` (19), ESLint 9, Prettier, workflow de CI. → [[Calidad y CI]]

### Fase A — Persistencia y biblioteca
`lib/store.js` (JSON atómico), `lib/library.js`, comandos `/playlist`, `/fav`, `/settings` (18 comandos), persistencia de ajustes, historial y **colas con reanudación** (`restoreQueues`, seek con `-ss`). Tests: 32. → [[ADR-004 Persistencia JSON atómica]], [[Persistencia y reanudación]]

### Fase B — Autoplay
`resolveRelated`, `autoQueueRelated`, `/autoplay` (19 comandos). Tests: 34. → [[ADR-006 Autoplay opt-in]]

### Fase D — Experiencia de usuario (2026-10-07)
De 19 a **21 comandos** y de 49 a **71 tests**. Todo con test de regresión:
| Mejora | Detalle |
|---|---|
| `/help` | Embed dinámico por categoría, `allowOutsideVoice` (ver más abajo) |
| `/status` | Latencia, uptime, servidores, cola y versiones (`ytdlp.version()`) |
| Selector en `/play` | `ytdlp.search(query, 5)` → `StringSelectMenu`; los resultados se guardan con TTL de 5 min y solo el usuario original puede elegir |
| `/queue` paginado | Embed de 10 por página + botones `queue:<n>`; el comando exporta `handleButton` → [[ADR-010 Componentes por prefijo]] |
| Rol DJ aplicado | `lib/dj.js` (`checkDj`, `countListeners`), flag `djOnly` en 5 comandos, también en el panel → [[ADR-011 Rol DJ y voto-skip]] |
| Botones con permisos | Comprueban canal de voz **y** canal del bot antes de actuar |
| Voto-skip | `registerSkipVote`: mayoría con 3+ oyentes, votos efímeros caducan al cambiar de pista |
| Carátulas y mención | `thumbnail` en el embed del panel y `/nowplaying`; «Pedida por» pasa de pie con ID a campo con `<@id>` |
| Repo git | `git init` + primer commit `9c27103` (`.env`, `.data/`, `node_modules/` fuera) |

Tests nuevos: `commands`, `queue`, `play`, `dj`, `skipvote`.

## Cierre de la jornada: documentación y correcciones
Al documentar el código aparecieron fallos que los tests anteriores no cubrían. Se corrigieron con test de regresión cada uno (→ **42 tests**):
| Fallo | Corrección |
|---|---|
| Ctrl+C **borraba** `queues.json` (se destruía antes de guardar) | `saveAndDestroyAll()` → [[ADR-009 Apagado que guarda antes de destruir]] |
| `persistGuild` borraba `djRoleId` al cambiar volumen/loop | Fusiona en vez de reemplazar |
| `failStreak` contaba fallos no consecutivos | Se reinicia al reproducir con éxito |
| `/volume` **saltaba a la siguiente canción** y perdía la actual | Marca `restart`: reabre la misma pista en su posición → [[Comandos de audio]] |
| `/skipto 1` saltaba en vez de reiniciar | Usa el mismo mecanismo `restart` |
| `positionMs` ignoraba el seek de arranque | `positionBaseMs` + `currentPositionMs()` |
| CI en Node 20 vs requisito Node ≥ 22.12 | CI en Node 22 y `engines` en `package.json` |

Además: `MEMORY.md`, este vault y un README nuevo.

## Comando `/help`
Nuevo comando (20 en total): embed con todos los comandos agrupados por categoría, construido **desde los comandos cargados** (no de una lista estática), por lo que refleja los nuevos comandos automáticamente. Cada comando declara su `category` (`Reproducción`, `Cola`, `Audio`, `Biblioteca`, `Administración`, `General`). Es el primer comando con `allowOutsideVoice: true`: **no** exige estar en un canal de voz. El contrato ampliado está en [[lib - commands]] y el test de contrato en `test/commands.test.js`.

**Ampliación posterior (2026-10-07):** la opción `comando:<nombre>` (con autocompletado) abre el **detalle** de un comando: descripción, argumentos o subcomandos, requisitos (canal de voz / música activa / rol DJ) y ejemplos. Los ejemplos salen del nuevo campo opcional `examples` del comando; si un comando sin argumentos no lo tiene, se usa el propio `/comando`. Tests: `test/help.test.js`.

## Métricas por hito
| Hito | Comandos | Tests |
|---|---|---|
| Inicio | 6 | 0 |
| Fase 3 | 15 | 0 |
| Fase 5 | 15 | 19 |
| Fase A | 18 | 32 |
| Fase B | 19 | 34 |
| Cierre (documentación) | 19 | 42 |
| `/help` | 20 | 49 |
| **Fase D** | **21** | **71** |
| Detalle en `/help` | 21 | **78** |

Siguiente: [[Roadmap]] · Pendiente conocido: [[Deuda técnica]]
