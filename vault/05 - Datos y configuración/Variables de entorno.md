---
tags: [configuracion]
updated: 2026-10-07
---

# Variables de entorno

Se leen de `.env` (vía `dotenv`) al arrancar. Plantilla: `.env.example`. Lectura y validación en [[config]].

## Obligatorias
| Variable | Descripción |
|---|---|
| `DISCORD_TOKEN` | Token del bot (pestaña *Bot*). **Secreto: no se sube a git** |
| `CLIENT_ID` | Application ID (pestaña *General Information*) |

Si falta alguna, el bot lo dice y **no arranca**.

## Opcionales
| Variable | Descripción | Defecto |
|---|---|---|
| `DEBUG` | Logs de depuración (`true`) | `false` |
| `MAX_QUEUE_SIZE` | Máx. de canciones **en espera** por servidor | `100` |
| `MAX_SONG_DURATION` | Duración máxima por canción, en segundos (`0` = sin límite) | `0` |
| `PLAY_COOLDOWN_MS` | Espera entre usos de `/play` por usuario (ms) | `3000` |
| `PREFETCH` | Precargar la siguiente pista (`false` para desactivar) | `true` |
| `YTDLP_COOKIES` | Ruta a un `cookies.txt` para yt-dlp | — |
| `YTDLP_PROXY` | Proxy para yt-dlp (p. ej. `socks5://127.0.0.1:1080`) | — |
| `DATA_DIR` | Carpeta de datos persistentes (relativa o absoluta) | `.data` |
| `AUTO_RESUME` | Reanudar la cola al arrancar (`false` para no) | `true` |
| `RESUME_MAX_AGE_H` | Antigüedad máxima (h) para reanudar una cola | `24` |

> [!warning] Un `0` explícito no desactiva
> Los numéricos usan `parseInt(valor) || defecto`: `PLAY_COOLDOWN_MS=0` vale `3000` y `RESUME_MAX_AGE_H=0` vale `24`. Solo `MAX_SONG_DURATION=0` funciona como «sin límite» (porque su defecto ya es 0). → [[Deuda técnica]].

## Cuándo usar cookies/proxy
Si YouTube bloquea tu IP (típico en servidores/VPS) y aparece «Sign in to confirm you're not a bot» o 403 constantes. Ver [[Solución de problemas]].

## Notas
- `DEBUG` se evalúa al cargar el logger; `dotenv` ya está cargado antes ([[index]], [[lib - logger]]).
- `.env` está en `.gitignore`. `.env.example` sí se versiona (sin secretos).
- Los tests fijan `DATA_DIR` temporal, `PREFETCH=false` y `AUTO_RESUME=false` por su cuenta ([[Guía de desarrollo]]).
