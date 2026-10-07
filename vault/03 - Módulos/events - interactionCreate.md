---
tags: [modulo, eventos]
file: events/interactionCreate.js
updated: 2026-10-07
---

# `events/interactionCreate.js`

Enruta **todas** las interacciones. [[index]] lo invoca desde el evento `InteractionCreate`.

## Orden de evaluación
```mermaid
flowchart TD
  A[interacción] --> B{¿botón?}
  B -- sí, prefijo music: --> UI[handleButton de lib/ui]
  B -- no --> C{¿autocompletado?}
  C -- sí --> AC[command.autocomplete]
  C -- no --> D{¿slash command?}
  D -- no --> Z[ignorar]
  D -- sí --> E{¿usuario en canal de voz?}
  E -- no --> R1[❌ Debes estar en un canal de voz]
  E -- sí --> F{¿requiresQueue y no hay current?}
  F -- sí --> R2[❌ No hay nada reproduciéndose]
  F -- no --> G[command.execute]
```

## Reglas aplicadas
1. **Botones**: solo los que empiezan por `music:`; los errores se registran y se tragan.
2. **Autocompletado**: no es un *chat input command*, por eso se comprueba **antes**; los errores solo se registran en `debug`.
3. **Canal de voz obligatorio para TODOS los slash commands**, incluidos `/queue`, `/history`, `/settings` y `/playlist list`.
4. **`requiresQueue`**: usa `queues.get(guildId)?.current`.

## Manejo de errores
- `10062` (Unknown interaction) y `40060` (ya respondida): aviso `warn` y salir. Suelen deberse a **dos instancias** del bot → [[ADR-007 Candado de instancia única]].
- Cualquier otro: `error` en consola y mensaje efímero «❌ Ocurrió un error…» (`editReply` si ya estaba diferida).

Los mensajes de error al usuario son **efímeros** (`MessageFlags.Ephemeral`); los errores de reproducción solo se registran.

Ver: [[lib - commands]] · [[lib - ui]] · [[Referencia de comandos]]
