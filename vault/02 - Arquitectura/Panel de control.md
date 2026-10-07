---
tags: [arquitectura, ui]
updated: 2026-10-07
---

# Panel de control

Mensaje con **embed + 6 botones** que refleja la reproducción. Código en [[lib - ui]].

## Qué muestra
- **Embed** «🎶 Reproduciendo ahora»: título enlazado, duración, volumen, nº en cola y quién la pidió.
- Si no hay pista: «⏹️ Sin reproducción».

## Botones (`customId = music:<acción>`)
| Botón | Acción | Qué hace |
|---|---|---|
| ⏮️ | `prev` | Reencola la anterior del historial y salta |
| ⏸️/▶️ | `toggle` | Pausa/reanuda (el icono cambia según el estado) |
| ⏭️ | `skip` | Salta la pista |
| 🔁/🔂 | `loop` | Rota `off → track → queue → off` (azul si activo) |
| 🔀 | `shuffle` | Mezcla la cola en espera |
| ⏹️ | `stop` | Destruye la cola y quita los botones |

## Cómo se actualiza
```mermaid
sequenceDiagram
  participant PL as lib/player
  participant IDX as index.js
  participant UI as lib/ui
  PL->>IDX: notifyUpdate(guildId) [callback]
  IDX->>UI: scheduleRender(guildId)
  UI->>UI: espera 800 ms (throttle)
  UI->>UI: renderPanel → edit() o send()
```
- **Callback inyectado**: [[lib - player]] no importa [[lib - ui]] (evita dependencia circular). `index.js` registra `setQueueUpdateHandler(scheduleRender)`.
- **Throttle de 800 ms** por servidor para no chocar con el límite de peticiones de Discord.
- Si el mensaje se borró, `edit()` falla, se pone `panelMessage = null` y el siguiente render crea uno nuevo.
- El canal del panel es `queue.textChannel`: el canal de texto donde se usó el primer comando.

## Limitaciones
- Los botones **no comprueban** que quien pulsa esté en el canal de voz ([[Deuda técnica]]).
- El pie del embed muestra el **ID** de quien pidió la canción, no una mención ([[Deuda técnica]]).
- El panel se redibuja tras un comando o evento, no inmediatamente tras reiniciar el bot.

Ver: [[Comandos de reproducción]] · [[events - interactionCreate]]
