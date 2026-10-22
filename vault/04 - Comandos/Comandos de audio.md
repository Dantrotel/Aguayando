---
tags: [comandos, audio]
updated: 2026-10-21
---

# Comandos de audio

Ver [[Referencia de comandos]].

## `/volume nivel:<0-200>` 🔒
Porcentaje entero. Internamente `volume = nivel / 100` (1 = 100 %, 2 = 200 %).

### Cómo se aplica
El volumen se aplica **en FFmpeg** (`-af volume=<v>`), no en un transformador en vivo. Por tanto:
1. Se guarda el nuevo valor (`guilds.json` y `queues.json`).
2. Si hay audio en curso (sonando o en pausa) se marca `queue.restart = { seekMs: posición actual }` y se para el player.
3. `onTrackEnd` ve el `restart` y **reabre la misma pista en esa posición** con el volumen nuevo.

Consecuencias: hay un **corte breve** (~2 s, lo que tarda yt-dlp en reabrir el stream) y un volumen ≠ 100 % fuerza el camino con FFmpeg ([[ADR-002 Opus directo sin FFmpeg]]).

> [!success] Corregido el 2026-10-07
> Antes, `/volume` paraba el player sin más y `onTrackEnd` lo interpretaba como fin de pista: **saltaba a la siguiente canción y perdía la actual**. Test de regresión en `test/player.test.js`. Pendiente de verificar con voz real.

Si todavía se está cargando la pista, no se reinicia nada: `playCurrent` lee el volumen nuevo al construir el recurso.

## `/autoplay estado:<on|off>`
Activa o desactiva la **radio infinita**. Se guarda por servidor y viene **apagada** → [[ADR-006 Autoplay opt-in]].

Con autoplay activo, cuando la cola queda vacía (y el último fin **no** fue un `/skip`), el bot busca relacionadas con la última pista (mix de YouTube) y encola hasta 5, evitando repetir lo del historial y la cola. Detalle en [[lib - player]] (`autoQueueRelated`).

`/settings autoplay` es equivalente ([[Comandos de administración]]).

## `/djmode estado:<on|off>`
Activa o desactiva la **sesión DJ**: música infinita personalizada (estilo DJ de Spotify pero **sin locución ni comentarios** acordado en [[ADR-013 Modo DJ sin locución]]).

- **Quién alimenta la sesión**: la biblioteca de quien lo activó (favoritos + todas sus playlists) más el historial del servidor. El comando responde con esos números; con biblioteca vacía lo avisa y la sesión se apoya en relacionadas.
- **Bloques de 6** ([[lib - djmode]]): favoritos + playlists + descubrimiento (`resolveRelated` sobre la actual/historial). Nunca repite lo de la cola, el historial reciente (20) ni lo ya pinchado (`djPicked`, 50 urls).
- **Relleno proactivo**: cuando quedan **≤ 2** canciones en espera, `djFill()` pide el siguiente bloque (antes de que se agote, sin huecos).
- **Prioridad**: con el modo DJ activo el **autoplay no interviene** (`onTrackEnd` comprueba `djMode` antes). `off` devuelve el control al autoplay.
- Se **persiste** como el autoplay (`djMode`/`djUserId` en `guilds.json`) más `djPicked` en `queues.json`: la sesión sobrevive reinicios. `/stop` destruye la cola (y con ella la sesión en curso), pero el modo queda activo para la próxima reproducción.
- No es `djOnly`: cualquiera puede activarlo.

Relacionados: [[lib - ytdlp]] · [[Estado de la cola]]
