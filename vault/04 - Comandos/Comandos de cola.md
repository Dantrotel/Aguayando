---
tags: [comandos]
updated: 2026-10-07
---

# Comandos de cola

Ver [[Referencia de comandos]] · estado en [[Estado de la cola]].

## `/queue`
Lista `[actual, ...en espera]` con el formato de [[lib - format]]: `▶️ 1. Título [3:46]`, `2. …`. Si está vacía → «📭 La cola está vacía» (efímero). No exige cola activa.

> [!bug] Límite de 2000 caracteres
> Todo va en un solo mensaje. Con colas largas (hasta 100 canciones) supera el límite de Discord y la respuesta falla. Paginación prevista → [[Roadmap]] (Fase D).

## `/nowplaying` 🔒
Embed con título enlazado, **duración**, **transcurrido** (`currentPositionMs`, suma el seek previo), **volumen** y **bucle** si está activo. El pie muestra el ID de quien la pidió ([[Deuda técnica]]).

## `/remove posicion:<n>` 🔒
Quita la posición `n` (1-based). Si es la 1 (la actual) se salta; en una cola **detenida sin reproducir** avanza a mano (no deja `skipFlag` colgado). Pasa el canal del usuario por si hay que conectar. Valida contra el total. Refresca el panel.

## `/clear` 🔒
Vacía **solo las canciones en espera**; la actual sigue. Responde cuántas quitó. Invalida la precarga.

## `/shuffle` 🔒
Fisher-Yates sobre las canciones en espera (la actual no se mueve). Exige **≥ 2 en espera**. Invalida la precarga.

## `/loop modo:<off|track|queue>` 🔒
| Modo | Efecto |
|---|---|
| `off` | Sin repetición |
| `track` | Repite la pista actual (un salto manual sí avanza) |
| `queue` | Al terminar, la actual vuelve al final de la cola |
Se guarda en `guilds.json`.

## `/history`
Últimas **15** reproducidas (más reciente primero) en un embed. El historial es **persistente** por servidor (máx. 50) → [[Archivos de datos]]. No exige cola activa.

Relacionados: [[Comandos de reproducción]] · [[Comandos de audio]] · [[lib - player]]
