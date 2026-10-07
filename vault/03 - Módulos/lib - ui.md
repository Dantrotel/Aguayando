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

`skip` no salta directo: llama a `registerSkipVote` de [[lib - player]] (con <3 oyentes salta; con 3+ exige mayoría y responde efímero con `x/y`).

Antes de la acción, `handleButton` comprueba (en este orden): que haya cola; que el usuario esté **en un canal de voz** y en el **mismo** que el bot; y, para las acciones fuertes (`DJ_ACTIONS` = `skip`, `stop`, `loop`, `prev`), el rol DJ con `checkDj` de [[lib - dj]].

Tras la acción hace `deferUpdate()` y `notifyUpdate()`. `stop` destruye la cola y responde con `interaction.update` quitando los botones.

## Limitaciones
- `prev` usa `history[length - 2]`: asume que la última entrada del historial es la actual.

## Dependencias
Importa de [[lib - player]] (`queues`, `skip`, `destroyQueue`, `shuffle`, `setLoop`, `notifyUpdate`, `registerSkipVote`), [[lib - dj]] (`checkDj`) y [[lib - format]]. El player **no** importa este módulo: le notifica por callback.

Enrutado de botones: [[events - interactionCreate]].
