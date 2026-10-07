---
tags: [adr, cola]
status: aceptada
date: 2026-10-06
---

# ADR-005 · Cola con `current` separada de `songs`

**Estado:** aceptada

## Contexto
La primera cola era un único array `songs` donde la posición 0 era la canción que sonaba. Al añadir `/remove`, `/skipto`, `/shuffle` y `/clear`, esa convención provocaba **errores de índice** («desfase de uno»), y obligaba a tratar el índice 0 como caso especial en cada operación.

## Decisión
Separar el estado:
- `queue.current`: pista sonando o cargando.
- `queue.songs`: pistas **en espera** (sin la actual).
- `getList(queue) = [current, ...songs]` para mostrar y para las posiciones que ve el usuario (1 = la actual).

## Consecuencias
**Positivas**: `shuffle`, `clearUpcoming` y `playNext` operan sobre `songs` sin tocar la actual; el avance es explícito (`current = songs.shift()`); `loop: 'queue'` es simple (`songs.push(current)`).
**Negativas**: hay que convertir posiciones de usuario a índices (`pos - 2` sobre `songs`); `enqueue` debe saber si la cola estaba vacía para fijar `current`.

## Reglas derivadas
- Nunca meter la actual dentro de `songs`.
- Las posiciones de comandos son **1-based sobre `getList`**.
- Todo cambio de `songs` invalida el prefetch y persiste ([[Estado de la cola]]).

Relacionado: [[lib - player]] · [[Comandos de cola]]
