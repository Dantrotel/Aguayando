---
tags: [modulo]
file: index.js
updated: 2026-10-07
---

# `index.js`

Punto de entrada. Crea el cliente de Discord, conecta módulos y gestiona el apagado.

## Arranque (en orden)
1. `require('dotenv').config()` — **debe ser lo primero**, antes de validar el entorno.
2. [[config]]: `validateConfig()` (sale si faltan `DISCORD_TOKEN`/`CLIENT_ID`), `validateBinaries()` (solo avisa) y `acquireLock()` ([[ADR-007 Candado de instancia única]]).
3. Crea el `Client` con intents `Guilds` y `GuildVoiceStates`.
4. `client.commands = loadCommands()` ([[lib - commands]]).
5. `setQueueUpdateHandler(scheduleRender)` — conecta [[lib - player]] con [[lib - ui]] sin dependencia circular.
6. `client.login(DISCORD_TOKEN)`.

## Eventos
| Evento | Qué hace |
|---|---|
| `ClientReady` | Log de conexión y `restoreQueues(client)` ([[Persistencia y reanudación]]) |
| `InteractionCreate` | Delega en [[events - interactionCreate]]; después, si existe cola sin `textChannel`, lo fija y programa el primer render del panel |
| `VoiceStateUpdate` | Cuenta los humanos del canal del bot y llama a `setChannelEmpty` (desconexión a los 15 s si no queda nadie) → [[Ciclo de vida de la voz]] |

## Manejo global de errores
`unhandledRejection` y `uncaughtException` se registran con el logger y **no** tumban el proceso.

## Apagado ordenado (`SIGINT` / `SIGTERM`)
```js
saveAndDestroyAll(); // guarda y destruye colas
store.flushAll();    // vuelca JSON pendiente
config.releaseLock();
client.destroy();
process.exit(0);
```
Es idempotente (`shuttingDown`). En Windows solo **Ctrl+C** dispara esto; `Stop-Process`/`taskkill /F` no → [[ADR-009 Apagado que guarda antes de destruir]].

## Notas
- El canal de texto del panel es el de **la primera interacción** que crea la cola.
- No registra comandos: eso es [[deploy-commands]].

Ver: [[Mapa de módulos]]
