---
tags: [modulo, utilidad]
file: lib/format.js
updated: 2026-10-07
---

# `lib/format.js`

Utilidades de presentación. Sin dependencias.

## `formatDuration(segundos)`
Convierte segundos a `m:ss` o `h:mm:ss`. Devuelve `null` si el valor no es un número finito o es negativo.

| Entrada | Salida |
|---|---|
| `0` | `0:00` |
| `65` | `1:05` |
| `226` | `3:46` |
| `3725` | `1:02:05` |
| `null` / `NaN` / `-1` | `null` |

## `formatSong(song, index?)`
Texto de una canción: `"<n>. <título> [m:ss]"`. El prefijo solo aparece si se pasa `index` (0-based → se muestra `index + 1`); la duración solo si existe.

```
formatSong({ title: 'Tema', duration: 226 }, 0) // "1. Tema [3:46]"
formatSong({ title: 'Directo', duration: null }) // "Directo"
```

Usado por: [[Comandos de cola]] (`/queue`, `/history`) y [[lib - ui]].

Tests: `test/format.test.js`.
