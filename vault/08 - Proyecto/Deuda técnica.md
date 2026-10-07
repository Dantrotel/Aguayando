---
tags: [proyecto, deuda]
updated: 2026-10-07
---

# Deuda técnica y limitaciones conocidas

Registro **honesto** de lo que no funciona del todo o no está verificado. Resumen corto en `MEMORY.md`. Gravedad: 🔴 afecta al uso · 🟠 limitación notable · 🟡 menor.

## Abiertos

### 🔴 El rol de DJ no se aplica
`/settings dj` guarda `djRoleId` y `/settings ver` lo muestra, pero **ningún comando ni botón lo comprueba**. → Fase D.3 ([[Roadmap]]).

### 🔴 `/queue` falla con colas largas
Un solo mensaje de texto; con muchas canciones supera los 2000 caracteres de Discord. → Fase D.2.

### 🟠 Los botones no comprueban nada
`handleButton` no verifica que quien pulsa esté en el canal de voz (ni rol DJ). Cualquier miembro del servidor con acceso al canal de texto puede parar la música. → [[lib - ui]], Fase D.3.

### 🟠 Voz obligatoria para casi todos los comandos
`interactionCreate` exige estar en un canal de voz para todos los comandos salvo `/help` (`allowOutsideVoice`). Es una decisión heredada; probablemente solo debería aplicarse a los que afectan a la reproducción (`/queue`, `/history`, `/settings`, `/playlist list`… siguen pidiéndola).

### 🟠 Una URL con `list=` siempre es playlist
Pegar `…watch?v=X&list=RDX` encola hasta 50 de la mix en vez de solo `X`. Habría que distinguir mixes `RD…`/`start_radio` de playlists reales.

### 🟠 Los `0` explícitos no desactivan nada
`PLAY_COOLDOWN_MS=0` vale 3000 y `RESUME_MAX_AGE_H=0` vale 24 (`parseInt(x) || defecto`). La rama `playCooldownMs <= 0` de `play.js` es inalcanzable. Usar `Number.isFinite` en vez de `||`. → [[Variables de entorno]]

### 🟡 Pie del embed con ID crudo
El panel y `/nowplaying` muestran «Pedida por 123456789…» en vez de una mención.

### 🟡 `autoQueueRelated` no programa la desconexión si `seed === autoSeed`
En ese caso retorna sin pasar por el camino de inactividad; el bot podría quedarse conectado sin nada que reproducir. Caso raro (mismo origen dos veces seguidas).

### 🟡 Otros
- `/volume` y la reanudación reabren la pista con FFmpeg (corte de ~2 s al cambiar el volumen).
- El botón `prev` asume que `history[length - 2]` es la anterior.
- Sin límite de tamaño ni de número de playlists/favoritos por usuario; el nombre de la playlist no se valida.
- `buildResource` está exportado pero ya no se usa (código muerto).
- El panel no se redibuja tras un reinicio hasta el siguiente comando o evento.
- `loop: queue` combinado con autoplay no está probado.
- Los comandos (`execute`) no tienen tests; solo las funciones de `lib/`.
- **No es un repositorio git**; el CI no se ha ejecutado nunca → [[Calidad y CI]].

## Verificado en vivo vs solo en tests
| Verificado en vivo | Solo tests o mocks |
|---|---|
| `/play` con voz real (registros tras actualizar a voice 0.19) | Panel y botones |
| Arranque, `deploy`, bloqueo de segunda instancia, candado obsoleto | Autocompletado en el cliente |
| `resolve`, `resolvePlaylist`, `resolveRelated`, `autocomplete` contra YouTube real | `/playlist`, `/fav`, `/settings` |
| Seek con FFmpeg (el player llegó a `playing`) | Reanudación tras reinicio, apagado con Ctrl+C |
| | Autoplay con voz, prefetch con voz, `/volume` corregido |
| | Cola inerte restaurada (arranque, skip/remove, canal conservado) |

## Corregidos el 2026-10-07 (para el registro)
Apagado que borraba `queues.json` ([[ADR-009 Apagado que guarda antes de destruir]]) · `persistGuild` que borraba `djRoleId` · `failStreak` no consecutivo · `/volume` que saltaba la pista · `/skipto 1` que saltaba en vez de reiniciar · `positionMs` sin el seek · CI en Node 20 · **cola restaurada sin reproducir que quedaba inerte**: `/play`, `/playnext`, `/playlist load` y `/fav play` llaman siempre a `ensurePlaying` (con guarda de `queue.loading`), `skip`/`removeAt(1)`/`jumpTo(n)` usan `stopAndAdvance` (avanzan a mano cuando el player está idle, `stop()` no emite el evento y dejaba `skipFlag` colgado), `/resume` arranca la cola detenida y `/pause` responde con honestidad; `restoreQueues` recupera `channel`/`textChannel` aunque no reanude y `serializeQueue` conserva `voiceChannelId` como respaldo. Detalle en [[Historial de fases]].

Ver: [[Roadmap]] · [[Solución de problemas]]
