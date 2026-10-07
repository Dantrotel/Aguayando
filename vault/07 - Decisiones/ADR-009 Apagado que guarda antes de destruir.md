---
tags: [adr, persistencia, bug]
status: aceptada
date: 2026-10-07
---

# ADR-009 · El apagado guarda las colas **antes** de destruirlas

**Estado:** aceptada · nace de un bug real

## Contexto
La reanudación tras reiniciar (Fase A) depende de `queues.json`. Al repasar el flujo de apagado para documentarlo, se vio que `shutdown()` llamaba a `destroyAll()`, que:
1. destruye todas las colas (las quita del `Map` `queues`), y **después**
2. llama a `persistQueues()`, que serializa lo que haya en `queues`… que ya está **vacío**.

Resultado reproducido: tras un Ctrl+C, `queues.json` quedaba en `{}`. Es decir, **la cola se borraba justo al apagar de forma ordenada**, y la reanudación solo habría funcionado tras un cierre brusco (gracias al guardado periódico de 10 s). Los tests de la Fase A no lo detectaron porque probaban la persistencia, no la secuencia de apagado.

## Decisión
Nueva función `saveAndDestroyAll()` en `lib/player.js`:
```js
function saveAndDestroyAll() {
  persistQueues();                  // 1) foto del estado con las colas aún vivas
  destroyAll({ persist: false });   // 2) destruir sin volver a persistir
}
```
`shutdown()` en [[index]] usa `saveAndDestroyAll()` y después `store.flushAll()`. Test de regresión en `test/player.test.js`.

## Consecuencias
- Un Ctrl+C conserva la cola y la posición para reanudar.
- `destroyAll()` sigue existiendo (con `persist` por defecto `true`) para usos donde **sí** se quiere olvidar la cola; **no usarlo para apagar**.
- Regla del proyecto: *apagar = `saveAndDestroyAll()`*.
- Pendiente de comprobar en vivo (reiniciar con gente en el canal) → [[Deuda técnica]].

## Lección
Cuando una operación «persiste al terminar» pero vacía antes el estado que persiste, el orden importa. Probar **el flujo completo** (apagar → leer disco), no solo las piezas.

Relacionado: [[Persistencia y reanudación]] · [[ADR-004 Persistencia JSON atómica]] · [[lib - player]]
