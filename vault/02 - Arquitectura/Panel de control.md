---
tags: [arquitectura, ui]
updated: 2026-10-07
---

# Panel de control

Mensaje con **embed + 6 botones** que refleja la reproducción. Código en [[lib - ui]].

## Qué muestra
- **Embed** «🎶 Reproduciendo ahora»: título enlazado, **carátula** (`thumbnail`), duración, volumen, nº en cola y, en un campo, **mención real** (`<@id>`) de quien la pidió.
- Si no hay pista: «⏹️ Sin reproducción».

## Botones (`customId = music:<acción>`)
| Botón | Acción | Qué hace |
|---|---|---|
| ⏮️ | `prev` | Reencola la anterior del historial y salta |
| ⏸️/▶️ | `toggle` | Pausa/reanuda (el icono cambia según el estado) |
| ⏭️ | `skip` | **Vota** el salto: con <3 oyentes salta; con 3+ exige mayoría |
| 🔁/🔂 | `loop` | Rota `off → track → queue → off` (azul si activo) |
| 🔀 | `shuffle` | Mezcla la cola en espera |
| ⏹️ | `stop` | Destruye la cola y quita los botones |

## Comprobaciones al pulsar (antes de la acción)
1. **Hay cola**; si no: «❌ No hay nada reproduciéndose».
2. **Estás en un canal de voz** y, si el bot reproduce, **en el mismo** que él.
3. **Rol DJ**: las acciones fuertes (`skip`, `stop`, `loop`, `prev`) pasan por `checkDj` → [[lib - dj]] / [[ADR-011 Rol DJ y voto-skip]].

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
- El panel se redibuja tras un comando o evento, no inmediatamente tras reiniciar el bot.
- El voto del botón de salto y el de `/skip` comparten los mismos votos (`queue.skipVotes`).

Ver: [[Comandos de reproducción]] · [[events - interactionCreate]]
