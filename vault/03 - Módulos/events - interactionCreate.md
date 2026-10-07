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
  A[interacción] --> B{¿botón o menú?}
  B -- sí, prefijo music: --> UI[handleButton de lib/ui]
  B -- sí, otro prefijo --> CMD2{"commands[prefijo].handleButton / handleSelect"}
  B -- no --> C{¿autocompletado?}
  C -- sí --> AC[command.autocomplete]
  C -- no --> D{¿slash command?}
  D -- no --> Z[ignorar]
  D -- sí --> E{¿usuario en canal de voz?}
  E -- no, y sin allowOutsideVoice --> R1[❌ Debes estar en un canal de voz]
  E -- sí --> F{¿requiresQueue y no hay current?}
  F -- sí --> R2[❌ No hay nada reproduciéndose]
  F -- no --> G{¿djOnly y checkDj falla?}
  G -- sí --> R3[⚠️ Solo el DJ...]
  G -- no --> H[command.execute]
```

## Reglas aplicadas
1. **Componentes por prefijo** del `customId` (ver [[ADR-010 Componentes por prefijo]]): `music:*` → `handleButton` de [[lib - ui]]; el resto → `commands[prefijo]` con su `handleButton` (botón) o `handleSelect` (menú). Ejemplos: `queue:2` pagina [[Comandos de cola|/queue]], `play:select:<userId>` es el selector de `/play`. Los errores se registran y se tragan.
2. **Autocompletado**: no es un *chat input command*, por eso se comprueba **antes**; los errores solo se registran en `debug`.
3. **Canal de voz obligatorio** para todos los slash commands salvo los marcados `allowOutsideVoice` (`/help` y `/status`).
4. **`requiresQueue`**: usa `queues.get(guildId)?.current`.
5. **`djOnly`**: si el comando lo trae, pasa por `checkDj` de [[lib - dj]] antes de ejecutar (solo restringe con rol configurado y 2+ oyentes).

## Manejo de errores
- `10062` (Unknown interaction) y `40060` (ya respondida): aviso `warn` y salir. Suelen deberse a **dos instancias** del bot → [[ADR-007 Candado de instancia única]].
- Cualquier otro: `error` en consola y mensaje efímero «❌ Ocurrió un error…» (`editReply` si ya estaba diferida).

Los mensajes de error al usuario son **efímeros** (`MessageFlags.Ephemeral`); los errores de reproducción solo se registran.

Ver: [[lib - commands]] · [[lib - ui]] · [[Referencia de comandos]]
