---
tags: [comandos, biblioteca]
updated: 2026-10-07
---

# Comandos de biblioteca

Datos **por usuario** (no por servidor) en `library.json` → [[lib - library]], esquema en [[Archivos de datos]].

## `/playlist`
| Subcomando | Opción | Qué hace |
|---|---|---|
| `save` | `nombre` | Guarda la cola actual (`[actual, ...espera]`) como playlist. Sobrescribe si existe. Error si no hay canciones |
| `load` | `nombre` (autocompletado) | Encola las canciones de la playlist y llama a `ensurePlaying` (arranca una cola vacía o reanuda una restaurada sin reproducir) |
| `list` | — | Embed con tus playlists y nº de canciones |
| `delete` | `nombre` (autocompletado) | Elimina una playlist |

El autocompletado solo ofrece **tus** playlists (filtra por lo escrito, máx. 25).

## `/fav`
| Subcomando | Opción | Qué hace |
|---|---|---|
| `add` | — | Añade la **canción actual** a favoritos (avisa si ya estaba) |
| `remove` | `nombre` (autocompletado) | Quita un favorito |
| `list` | — | Embed numerado de tus favoritos |
| `play` | `nombre` (autocompletado) | Encola ese favorito y llama a `ensurePlaying`; si la cola ya tenía cosas responde «⭐ Favorito en la cola … (posición N)» |

En `remove` y `play`, el **valor** del autocompletado es la URL; el texto visible es el título.

## Notas
- `/fav add` exige una canción en curso (`requiresQueue` no está marcado, pero lo comprueba dentro).
- Al cargar una playlist se respeta `MAX_QUEUE_SIZE`: se detiene al llenarse.
- No hay límite al tamaño ni al número de playlists por usuario ([[Deuda técnica]] / [[Roadmap]]).

Relacionados: [[Comandos de reproducción]] · [[Persistencia y reanudación]]
