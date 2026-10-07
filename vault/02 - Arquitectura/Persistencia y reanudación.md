---
tags: [arquitectura, persistencia]
updated: 2026-10-07
---

# Persistencia y reanudación

## Qué se guarda y dónde
Todo en `DATA_DIR` (por defecto `.data/`) mediante [[lib - store]]. Esquemas en [[Archivos de datos]].

| Archivo | Quién lo escribe | Cuándo |
|---|---|---|
| `guilds.json` | [[lib - player]] (`persistGuild`), [[Comandos de administración]] | Al cambiar volumen, loop, autoplay, rol DJ |
| `queues.json` | [[lib - player]] (`persistQueues`) | Al cambiar la cola, al empezar una pista, cada 10 s (posición) y al apagar |
| `history.json` | [[lib - player]] (`persistHistory`) | Al empezar una pista nueva |
| `library.json` | [[lib - library]] | Al guardar playlists/favoritos |

## Escritura segura
1. Se serializa a `<archivo>.json.tmp`.
2. Se hace `rename` sobre el definitivo (atómico en el mismo volumen).
3. Las escrituras se **agrupan** con *debounce* de 1 s. `flushAll()` fuerza todo (apagado).

Si un JSON está corrupto, `readJson` registra un aviso y usa el valor por defecto (el bot arranca igual). Ojo: la siguiente escritura sobrescribe el archivo corrupto.

## Reanudación al arrancar (`restoreQueues`)
```mermaid
flowchart TD
  A[ClientReady] --> B[leer queues.json]
  B --> C{¿savedAt más viejo que RESUME_MAX_AGE_H?}
  C -- sí --> X[descartar]
  C -- no --> D[reconstruir current, songs, volume, loop]
  D --> E{¿AUTO_RESUME y hay canal de voz guardado?}
  E -- no --> Y[cola restaurada, sin sonar]
  E -- sí --> F{¿canal existe y hay humanos?}
  F -- no --> Y
  F -- sí --> G[conectar y playCurrent con seekMs]
```
- La posición se guarda en `positionMs`; al reanudar se abre el stream con **FFmpeg y `-ss`** (el camino Opus directo no permite seek).
- Si la pista falla al reanudar, se salta; tras 3 fallos **consecutivos** se detiene (`MAX_RESUME_SKIPS`).
- Se recuperan `channel` y `textChannel` **aunque no se reanude** (canal vacío o `AUTO_RESUME=false`): así la cola no está inerte y no se pierde `voiceChannelId` al volver a guardarse. Aun sin reconectar, `serializeQueue` guarda `voiceChannelId` del último canal conocido como respaldo. La cola arranca con `/play`, `/skip`, `/resume` o al cargar una playlist → [[Deuda técnica]] (corregido 2026-10-07).

## Apagado ordenado
`shutdown` en [[index]] llama a `saveAndDestroyAll()`: **primero** guarda las colas y **luego** las destruye. Usar `destroyAll()` aquí borraría `queues.json` → [[ADR-009 Apagado que guarda antes de destruir]].

## Qué NO se persiste
- Procesos (yt-dlp/ffmpeg), conexión de voz, el `AudioPlayer`, la precarga y el mensaje del panel.
- Por eso tras un reinicio el panel se vuelve a dibujar con el siguiente comando o evento.

## Limitaciones conocidas
Ver [[Deuda técnica]]: `RESUME_MAX_AGE_H=0` no desactiva la caducidad.

Ver también: [[ADR-004 Persistencia JSON atómica]] · [[Variables de entorno]]
