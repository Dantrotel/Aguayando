---
tags: [modulo, djmode]
file: lib/djmode.js
updated: 2026-10-22
---

# `lib/djmode.js`

Curación de la **sesión DJ**: decide qué canciones entra en el bloque siguiente. Decisiones en [[ADR-013 Modo DJ sin locución]].

Es una librería **pura**: no toca la red, el reproductor ni la cola. El descubrimiento con yt-dlp y el encolado los orquesta `djFill()` en [[lib - player]].

## Constantes
| Constante | Valor | Qué es |
|---|---|---|
| `BLOCK_SIZE` | 6 | Pistas por bloque del DJ |
| `LOW_WATER` | 2 | Con ≤ 2 en espera se pide el siguiente bloque (relleno **proactivo**) |
| `PICKED_LIMIT` | 50 | urls de la sesión que se recuerdan para no repetir |
| `HISTORY_SEEN` | 20 | Historial reciente que cuenta como «ya visto» |

## Cómo arma un bloque (`pickBlock`)
Entrada: `favs`, `playlistSongs`, `history`, `current`, `queueUrls`, `picked`, `limit`, `maxDuration` (s), `rng` opcional. Sale `{ songs, seed, rest }`:

1. **Vistos** (`buildSeen`): urls de la cola + historial reciente (20) + ya elegidas en la sesión.
2. **Semilla** del descubrimiento: `current` → última del historial → un favorito → `null`.
3. La biblioteca ocupa `limit - 2` (los 2 huecos son para descubrimiento; sin semilla, todo biblioteca): **mitad favoritos, el resto playlists** (mezclados con Fisher-Yates; RNG inyectable para tests).
4. **`rest`** = biblioteca no consumida, para completar el bloque si el descubrimiento viene corto.
5. Filtra lo visto y lo que supere `maxDuration` (`settings.maxSongDuration`; `0` = sin límite).

## El descubrimiento vive en el player
`djFill()` (no aquí) pide `ytdlp.resolveRelated(seed, need)` y completa hasta `BLOCK_SIZE`; si falla o viene corto, rellena con `rest`. Después revalida la cola (hubo un `await`), encola con `enqueue` (respeta `queue-full`/`too-long`), guarda `djPicked` y arranca con `ensurePlaying` si hace falta.

## Exporta
| Función | Qué hace |
|---|---|
| `pickBlock(opts)` | Selección pura de un bloque (ver arriba) |
| `buildSeen(opts)` | Set de urls ya vistas (cola + historial + sesión) |
| `libraryFor(userId)` | `{ favs, playlistSongs }` de [[lib - library]] (todas las playlists aplanadas) |
| `sessionSummary(userId)` | `{ favs, playlists, playlistSongs }` para el mensaje de `/djmode` |
| `shuffle(arr, rng?)` | Fisher-Yates con RNG inyectable |
| `styleFor(index, mode)` | Estilo de la envolvente de un cruce: fijo si `settings.transitionStyle` no es `auto`, o rota `bass → crossfade → echo` por `mixIndex` (→ [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]) |

`STYLE_ROTATION = ['bass', 'crossfade', 'echo']` — la rotación que usa `styleFor`.

## Quién lo usa
- [[lib - player]] — `djFill()`, `setDjMode()` y la llamada desde `onTrackEnd` (baja reserva).
- `commands/djmode.js` — `sessionSummary` para la respuesta del comando.

Tests: `test/djmode.test.js` (selección pura + integración con el player, sin red).

Ver: [[Referencia de comandos]] · [[ADR-013 Modo DJ sin locución]] · [[lib - player]]
