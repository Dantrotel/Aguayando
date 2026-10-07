---
tags: [adr, operaciones]
status: aceptada
date: 2026-10-06
---

# ADR-007 · Candado de instancia única

**Estado:** aceptada

## Contexto
Apareció `DiscordAPIError[10062]: Unknown interaction` al ejecutar comandos. **Causa verificada**: había dos procesos `node index.js` a la vez con el mismo token (uno de las 18:58 y otro de las 21:06). Cada interacción se entrega a ambas sesiones; la que responde primero «gana» y la otra recibe un 404.

## Decisión
`config.acquireLock()` crea `.bot.lock` con el PID al arrancar:
- Si existe y el PID **sigue vivo** → error claro y `exit(1)`.
- Si el PID está muerto → «candado obsoleto», se reemplaza.
- `releaseLock()` en el apagado, y solo si el PID del archivo es el propio.
Además, `interactionCreate` trata `10062`/`40060` como aviso (sin *stack trace*).

## Consecuencias
- Imposible lanzar dos instancias por descuido.
- Tras un cierre forzado queda un candado obsoleto; se limpia solo al siguiente arranque.
- `process.kill(pid, 0)` en Windows: `EPERM` se considera «vivo».
- **No protege** frente a dos copias del proyecto en carpetas distintas (cada una tendría su `.bot.lock`).

Relacionado: [[config]] · [[Solución de problemas]] · [[Ejecución y despliegue]]
