---
tags: [modulo, ui]
file: lib/ui.js
updated: 2026-10-07
---

# `lib/ui.js`

Panel de control: construye el embed y los botones, los dibuja/edita y atiende los clics. Explicación funcional en [[Panel de control]].

## Exporta
`scheduleRender`, `handleButton`, `BUTTON_PREFIX` (`'music'`).

## Funciones
| Función | Descripción |
|---|---|
| `buildButtons(queue)` | Fila de 6 botones; el icono de pausa y el estilo del loop dependen del estado |
| `buildEmbed(queue)` | Embed «Reproduciendo ahora» (o «Sin reproducción») |
| `renderPanel(guildId)` | `edit()` del mensaje existente o `send()` en `queue.textChannel`; si falla, `panelMessage = null` |
| `scheduleRender(guildId)` | Throttle de **800 ms** por servidor (`pendingScheduled`) |
| `handleButton(interaction)` | Ejecuta la acción según `customId` (`music:<acción>`) |

## Acciones de botón
`toggle`, `skip`, `stop`, `shuffle`, `loop` (rota `off → track → queue`), `prev` (reencola la penúltima del historial y salta).

Tras la acción hace `deferUpdate()` y `notifyUpdate()`. `stop` destruye la cola y responde con `interaction.update` quitando los botones.

## Limitaciones
- `handleButton` **no verifica** que el usuario esté en el canal de voz ni el rol DJ ([[Deuda técnica]]).
- El pie del embed usa el ID de `requestedBy` en bruto.
- `prev` usa `history[length - 2]`: asume que la última entrada del historial es la actual.

## Dependencias
Importa de [[lib - player]] (`queues`, `skip`, `destroyQueue`, `shuffle`, `setLoop`, `notifyUpdate`) y [[lib - format]]. El player **no** importa este módulo: le notifica por callback.

Enrutado de botones: [[events - interactionCreate]].
