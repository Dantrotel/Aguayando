---
tags: [modulo, nucleo]
file: lib/ytdlp.js
updated: 2026-10-22
---

# `lib/ytdlp.js`

**Único punto de contacto con `yt-dlp` y FFmpeg.** Ningún otro módulo lanza esos procesos → [[ADR-001 yt-dlp como backend]].

## Exporta
`isUrl`, `isPlaylistUrl`, `resolve`, `search`, `version`, `resolvePlaylist`, `resolveRelated`, `videoId`, `autocomplete`, `openStream`, `resourceFromOpened`, `buildResource`, `closeOpened`, `ffmpegArgs`, `pcmFromOpened`, `pcmSnippet`.

## Metadatos (sin descargar)
Todas usan `runYtDlp` (timeout 30 s, buffer 4 MB) y los argumentos comunes de cookies/proxy (`baseArgs`). Las que devuelven una canción imprimen `SONG_PRINT` = `título \t duración \t URL \t carátula`.

| Función | Qué hace |
|---|---|
| `resolve(query)` | **Una sola llamada**: si es URL extrae metadatos; si no, `ytsearch1:<texto>`. Devuelve `{ title, url, duration, thumbnail }` o `null` |
| `search(query, limit=5)` | `ytsearch<n>:` con `SONG_PRINT`; devuelve un **array** de canciones (alimenta el selector de `/play`) |
| `version()` | `yt-dlp --version` con timeout de 5 s (para `/status`); `null` si falla |
| `resolvePlaylist(url)` | `--flat-playlist`; devuelve la lista de canciones |
| `resolveRelated(url, limit=10)` | Mix de YouTube (`watch?v=<id>&list=RD<id>`), sin la canción de origen |
| `videoId(url)` | Extrae el ID de 11 caracteres (`v=`, `youtu.be/`, `/shorts/`, `/embed/`) |
| `isUrl` / `isPlaylistUrl` | Detección por regex (`https?://`, y `list=`) |
| `autocomplete(texto)` | Sugerencias de la API pública de YouTube (`suggestqueries-clients6`), timeout 2 s, hasta 25 |

> [!note] Una URL con `list=` siempre se trata como playlist
> Incluye mixes `RD…`. Una URL de vídeo con `&list=RD…` encola hasta 50 de la mix en vez de solo ese vídeo → [[Deuda técnica]].

## Audio
### `openStream(url, attempts = 3)`
Lanza `yt-dlp -o - -f bestaudio --no-playlist <url>` y espera los primeros bytes. Reintenta si no llegan (403 intermitente) → [[ADR-003 Reintentos ante 403]]. Devuelve `{ proc, stream, type }`.
- `type` sale de la **firma** (magic bytes): webm `1A45DFA3`, ogg `OggS`.
- `peekHeader` reinserta los bytes leídos (no consume), con timeout de 15 s.

### `resourceFromOpened(opened, { volume = 1, seekMs = 0 })`
| Condición | Camino |
|---|---|
| `type` Opus **y** `volume === 1` **y** `seekMs === 0` | Opus directo, sin FFmpeg (1 proceso) |
| Cualquier otra | FFmpeg → PCM `s16le 48000 Hz estéreo` (2 procesos) |

→ [[ADR-002 Opus directo sin FFmpeg]].

### `ffmpegArgs(volume, seekMs, filter)` (función pura)
```
[-ss <s>]  -i pipe:0  -loglevel error  [-af <filtro>[,volume=<v>]]  -f s16le -ar 48000 -ac 2  pipe:1
```
- `-ss` va **antes** de `-i` (seek de entrada: más rápido y preciso).
- `filter` (opcional) se antepone a `volume` en un mismo `-af` → la cadena `atempo` de los cruces ([[lib - filters]]).
- **Nunca** `-analyzeduration 0` (causaba fallos intermitentes).

### `pcmFromOpened(opened, { volume, seekMs, filter })` — para el mezclador
Como `resourceFromOpened`, pero devuelve el **PCM crudo**: `{ proc, stream, procs }` con `stream` = stdout de FFmpeg (s16le 48 kHz estéreo, con ganancia/seek/filtro aplicados). La salida no nace un `AudioResource`: la ingiere [[lib - transition]] en el mezclador de los cruces → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]].

### `pcmSnippet(url, seconds, attempts = 2)` / `tryPcmSnippet`
Recorta de una URL los primeros `seconds` de audio ya convertidos a **s16le mono 48 kHz** para analizar el BPM (lo usa [[lib - bpm]]). Reintenta `attempts` veces; `tryPcmSnippet` envuelve errores y devuelve `null`.

### Otros
- `closeOpened(opened)` — mata el proceso de un stream que no se usará.
- `buildResource(url, opts)` — atajo `openStream` + `resourceFromOpened` (hoy no lo usa el player).

## Robustez
- Listeners de `error` en `stdout`/`stdin` de los hijos: un `EPIPE` no tumba el proceso.
- Cookies y proxy opcionales: `YTDLP_COOKIES`, `YTDLP_PROXY` ([[Variables de entorno]]).

## Tests
`test/ytdlp.test.js`: `isUrl`, `isPlaylistUrl`, `videoId`, `ffmpegArgs`. El resto requiere red/binarios.

Usado por: [[lib - player]], [[Comandos de reproducción]], [[Comandos de biblioteca]].
