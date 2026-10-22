---
tags: [operaciones, calidad]
updated: 2026-10-22
---

# Calidad y CI

## Estado actual
| Comprobación | Resultado (2026-10-22) |
|---|---|
| Tests (`npm test`) | **119** pasan |
| ESLint (`npm run lint`) | 0 problemas |
| Prettier (`--check`) | Todo formateado |
| `node --check` | OK en todos los `.js` |

## Tests (`test/`)
| Archivo | Cubre |
|---|---|
| `format.test.js` | `formatDuration`, `formatSong` |
| `ytdlp.test.js` | `isUrl`, `isPlaylistUrl`, `videoId`, `ffmpegArgs` (seek antes de `-i`, ganancia) |
| `store.test.js` | Escritura atómica, fallback ante JSON roto, `flushAll` |
| `library.test.js` | Favoritos y playlists (añadir, duplicado, borrar, persistir) |
| `player.test.js` | Cola (enqueue, playNext, remove, shuffle, clear), límites, loop/volumen, persistencia, **apagado conserva la cola**, **fusión de `djRoleId`**, autoplay (estado), **reinicio de pista (volumen, `skipto 1`)**, posición con seek |
| `commands.test.js` | Contrato de **todos** los comandos (data, execute, nombre único, categoría), lista `djOnly` congelada y formato de `examples` |
| `help.test.js` | `/help`: listado por categoría, detalle (`argumentos`/`requisitos`/`ejemplos`), nombre con `/` y en mayúsculas, desconocido efímero, subcomandos y autocompletado |
| `queue.test.js` | Paginación de `/queue` (página 1, botones, límites, fuera de rango, vacío) |
| `play.test.js` | Selector de `/play`: abre con 2+ resultados, encola la elegida, usuario ajeno, selector caducado, URL directa sin selector |
| `dj.test.js` | `checkDj`: sin rol, 1 oyente, bloqueo con 2+, DJ y moderador pasan; `countListeners` ignora bots |
| `skip.test.js` | `/skip` salta **directo** (sin votación) con 5 oyentes, canal distinto al del bot y cola sin nada reproduciéndose |
| `djmode.test.js` | Curación del modo DJ (`pickBlock`: cuotas, dedupe, duración, semilla) e integración (`setDjMode` arranca, relleno proactivo con ≤ 2 en espera, precedencia sobre autoplay, persistencia, `/djmode`) — con `ytdlp` simulado, sin red. Fija `TRANSITIONS=false` para probar el camino normal |
| `filters.test.js` | DSP de los cruces: `clampTempo`/`atempoChain` (encadenado), `equalPower`/`linearGain`, coeficientes del biquad, `LowpassStereo` y `EchoTail` |
| `bpm.test.js` | Detección de BPM con señales sintéticas (frecuencias conocidas y ruido no fiable), `snap` de octava, caché por URL y límite de concurrencia |
| `transition.test.js` | Decisiones puras (`plan`, `tempoPlan`, `styleFor`…), unidades del mezclador `PcmMix` (transparente, cruce *equal-power*, avería de la entrante con recuperación, `destroy`) e integración con el player: cruce completo con `atempo` en la entrante, cancelación con `/skip` y corte seco sin BPM — streams simulados, timers acortados |

Runner nativo `node:test` (sin dependencias). Técnicas en [[Guía de desarrollo]].

## ESLint (`eslint.config.js`, flat config)
`no-unused-vars` (warn, ignora `_x`), `no-undef` (error), `no-empty` (permite `catch {}` vacío), `eqeqeq` (warn, `smart`), `prefer-const` (warn). Entorno `node`, `commonjs`, ECMAScript 2023.

## Prettier (`.prettierrc.json`)
`singleQuote`, `printWidth: 120`, `trailingComma: all`, `arrowParens: always`. Ignora `node_modules/`, `package-lock.json`, `.env`, `.bot.lock`. El `--check` del CI solo mira `**/*.js` (no los `.md`).

## CI (`.github/workflows/ci.yml`)
En cada *push* a `main`/`master` y en *pull requests*:
1. `actions/checkout@v4`
2. `actions/setup-node@v4` con **Node 22** y caché de npm
3. `npm ci`
4. `npm run lint`
5. `npx prettier --check "**/*.js"`
6. `npm test`

> [!warning] El CI nunca se ha ejecutado
> Ya hay **repositorio git local** (primer commit `9c27103`, 2026-10-07) pero **sin remoto**, así que el workflow sigue sin ejecutarse: al subirlo a GitHub, comprueba la primera ejecución. Originalmente usaba Node 20, incompatible con `@discordjs/voice` (exige ≥ 22.12); se corrigió el 2026-10-07 y se añadió `engines` a `package.json`.

## Lo que falta
Cobertura de código, tests de integración con voz, y pruebas de los `execute` restantes (hoy los cubren `queue.test.js`, `play.test.js` y `skip.test.js`; el resto, no). Ver [[Roadmap]] (Fase F).

Ver: [[Guía de desarrollo]] · [[Deuda técnica]]
