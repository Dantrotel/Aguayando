---
tags: [comandos]
updated: 2026-10-07
---

# Comandos de reproducción

Ver tabla general en [[Referencia de comandos]]. Lógica en [[lib - player]] y [[lib - ytdlp]].

## `/play cancion:<texto o URL>`
Archivo: `commands/play.js` · con **autocompletado** (sugerencias de YouTube).

1. **Cooldown por usuario** (`PLAY_COOLDOWN_MS`, 3 s): si se repite antes, responde efímero «⏳ Espera un momento…».
2. `deferReply()`.
3. **Si la URL contiene `list=`** → se trata como playlist (`resolvePlaylist`): encola hasta **50** canciones (`PLAYLIST_LIMIT`), parando si la cola se llena.
4. **Si no** → `resolve()` (una llamada a yt-dlp) y `enqueue`.
5. **Siempre** llama a `ensurePlaying` (no hace nada si ya suena o si hay una carga en curso): así arranca una cola vacía y **reanuda una cola restaurada sin reproducir**. Mensaje: si la cola estaba vacía → «🎶 Reproduciendo: …»; si no → «✅ Agregada a la cola … (posición N)».

Rechazos: cola llena (`MAX_QUEUE_SIZE`), canción demasiado larga (`MAX_SONG_DURATION`), sin resultados.

> [!warning] Una URL de vídeo con `&list=` es una playlist
> Pegar `…watch?v=X&list=RDX` encola hasta 50 de la mix, no solo `X`. → [[Deuda técnica]].

> [!note] Cola restaurada sin reproducir
> Al primer `/play` (o `/skip`, `/resume`, `/playlist load`, `/fav play`) la cola vieja arranca desde su `current` y la canción nueva queda en cola. Para empezar de cero: `/stop` y volver a `/play`.

## `/playnext cancion:<texto o URL>`
Como `/play`, pero la inserta en la posición 2 (justo tras la actual) con `playNext`. Comprueba duración máxima y cola llena. Sin cooldown. También llama siempre a `ensurePlaying`.

## `/skip` 🔒
`skip(guildId, canalDelUsuario)`: marca `skipFlag` y para el player. No dispara el autoplay (es un salto manual). Si el player está *idle* (cola restaurada sin reproducir), avanza a la siguiente **a mano** y conecta al canal del usuario para reproducirla.

## `/skipto posicion:<n>` 🔒
Posición sobre la lista completa (1 = actual). Pasa el canal del usuario por si la cola estaba detenida y hay que conectar.
- `n = 1` → **reinicia la actual** desde el principio; si la cola estaba **detenida sin reproducir**, la arranca.
- `n > 1` → descarta las anteriores y salta a esa.
Valida `n ≤ total`.

## `/pause` y `/resume` 🔒
- `/pause`: `player.pause()` y refresco del panel. Si no hay audio en curso responde «❌ No hay nada reproduciéndose» (efímero), si ya está en pausa «⏸️ Ya está en pausa» y si se está cargando «⏳ Cargando la pista…».
- `/resume`: `player.unpause()`; si la cola está **detenida sin reproducir** (restaurada) la arranca con `ensurePlaying` en el canal del usuario. Si ya suena, «ℹ️ Ya se está reproduciendo».

## `/stop`
`destroyQueue(guildId)`: limpia temporizadores, mata procesos, destruye la conexión y persiste (la cola desaparece). **No** exige cola activa. En una cola inerte restaurada es la forma de limpiarla.

Relacionados: [[Comandos de cola]] · [[Flujo de reproducción]] · [[Panel de control]]
