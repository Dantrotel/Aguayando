---
tags: [modulo, persistencia]
file: lib/library.js
updated: 2026-10-07
---

# `lib/library.js`

Biblioteca personal por usuario: **favoritos** y **playlists**. Persiste en `library.json` mediante [[lib - store]].

## Exporta
`addFav`, `removeFav`, `listFavs`, `savePlaylist`, `loadPlaylist`, `listPlaylists`, `deletePlaylist`.

## Favoritos
| Función | Resultado |
|---|---|
| `addFav(userId, song)` | `true` si se añadió, `false` si esa URL ya estaba |
| `removeFav(userId, url)` | `true` si existía |
| `listFavs(userId)` | Copia del array |

Se guarda `{ title, url, duration }` (identidad = `url`).

## Playlists
| Función | Resultado |
|---|---|
| `savePlaylist(userId, nombre, songs)` | Crea o **sobrescribe**; guarda `{ title, url, duration, requestedBy }` |
| `loadPlaylist(userId, nombre)` | Copia de las canciones o `null` |
| `listPlaylists(userId)` | `[{ name, count }]` |
| `deletePlaylist(userId, nombre)` | `true` si existía |

Las playlists son **por usuario** (no por servidor): cada persona ve solo las suyas, en cualquier servidor.

## Detalles
- `db()` normaliza la estructura (`users`, `playlists`) por si el archivo es antiguo o está incompleto.
- Todas las escrituras llaman a `store.save('library')` (debounce de 1 s).
- No valida el nombre de la playlist (cualquier texto).

## Tests
`test/library.test.js`: favoritos (añadir, duplicado, quitar, persistir) y playlists (guardar, cargar, listar, borrar, inexistente).

Usado por: [[Comandos de biblioteca]] · Esquema: [[Archivos de datos]].
