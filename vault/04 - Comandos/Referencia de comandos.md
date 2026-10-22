---
tags: [comandos, referencia]
aliases: [Comandos]
updated: 2026-10-21
---

# Referencia de comandos

22 slash commands. Cada uno es un archivo en `commands/` ([[lib - commands]]).

> [!info] Reglas que aplican a todos
> - El usuario debe estar **en un canal de voz** (comprobado en [[events - interactionCreate]]), incluso para `/queue`, `/history` o `/settings`. **Excepción:** `/help` y `/status` (`allowOutsideVoice`).
> - 🔒 *requiresQueue*: exige que haya una pista en curso; si no, responde «❌ No hay nada reproduciéndose».
> - ⚖️ *djOnly*: con rol de DJ configurado y 2+ oyentes, solo DJ/moderador (`stop`, `skip`, `volume`, `clear`, `loop`) → [[lib - dj]].
> - Los avisos de error son **efímeros** (solo los ve quien ejecutó el comando).

## Reproducción → [[Comandos de reproducción]]
| Comando | Opciones | 🔒 | Resumen |
|---|---|---|---|
| `/play` | `cancion` (autocompletado) | — | Busca y **abre un selector** con los mejores resultados; las URLs van directas |
| `/playnext` | `cancion` (autocompletado) | — | Inserta justo después de la actual |
| `/skip` | — | ✔ | Salta la actual (directo, sin votación) |
| `/skipto` | `posicion` | ✔ | Salta a una posición (1 = reinicia la actual) |
| `/pause` | — | ✔ | Pausa |
| `/resume` | — | ✔ | Reanuda |
| `/stop` | — | — | Detiene y desconecta |

## Cola → [[Comandos de cola]]
| Comando | Opciones | 🔒 | Resumen |
|---|---|---|---|
| `/queue` | — | — | Muestra la cola **paginada** (10 por página, botones ⬅️➡️) |
| `/nowplaying` | — | ✔ | Embed de la pista actual (carátula + mención) |
| `/remove` | `posicion` | ✔ | Quita una canción |
| `/clear` | — | ✔ | Vacía la espera (deja la actual) |
| `/shuffle` | — | ✔ | Mezcla la espera |
| `/loop` | `modo` (off/track/queue) | ✔ | Repetición |
| `/history` | — | — | Últimas 15 reproducidas |

## Audio → [[Comandos de audio]]
| Comando | Opciones | 🔒 | Resumen |
|---|---|---|---|
| `/volume` | `nivel` 0–200 | ✔ | Volumen |
| `/autoplay` | `estado` on/off | — | Radio infinita |
| `/djmode` | `estado` on/off | — | **Sesión DJ**: música infinita personalizada desde tu biblioteca + relacionadas; manda sobre el autoplay → [[ADR-013 Modo DJ sin locución]] |

## Biblioteca → [[Comandos de biblioteca]]
| Comando | Subcomandos | Resumen |
|---|---|---|
| `/playlist` | `save` `load` `list` `delete` | Playlists propias |
| `/fav` | `add` `remove` `list` `play` | Favoritos propios |

## Administración → [[Comandos de administración]]
| Comando | Subcomandos | Permiso | Resumen |
|---|---|---|---|
| `/settings` | `volumen` `loop` `autoplay` `dj` `ver` | *Gestionar servidor* (por defecto) | Ajustes del servidor |

## Botones del panel
`⏮️ ⏯️ ⏭️ 🔁 🔀 ⏹️` → [[Panel de control]].

## General
| Comando | Resumen |
|---|---|
| `/help` | Lista todos los comandos agrupados por categoría (descripción de cada uno). Con `comando:<nombre>` (autocompletado) detalla uno: argumentos, subcomandos, requisitos y ejemplos. Se construye desde los comandos cargados, así que refleja los nuevos solo. **No** requiere canal de voz (`allowOutsideVoice`) |
| `/status` | Latencia de API, uptime, servidores, canciones en cola, versión del bot/Node/yt-dlp. **No** requiere canal de voz |

## Añadir un comando nuevo
Receta en [[lib - commands]] y [[Guía de desarrollo]]. No olvides `npm run deploy` ([[deploy-commands]]).
