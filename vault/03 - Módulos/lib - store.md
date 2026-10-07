---
tags: [modulo, persistencia]
file: lib/store.js
updated: 2026-10-07
---

# `lib/store.js`

Capa de persistencia JSON **genérica, atómica y con escritura diferida**. Nadie más escribe en `.data/` → [[ADR-004 Persistencia JSON atómica]].

## Exporta
`DATA_DIR`, `load`, `save`, `flush`, `flushAll`, `readJson`, `writeJsonAtomic`.

## Modelo
- **Caché en memoria** (`Map` nombre → objeto). Los módulos trabajan con el objeto devuelto por `load` y lo **mutan**; luego llaman a `save(nombre)`.
- `DATA_DIR`: `settings.dataDir`; si es relativo, cuelga de la raíz del proyecto.

## Funciones
| Función | Comportamiento |
|---|---|
| `load(nombre, fallback = {})` | Devuelve el objeto de la caché; la primera vez lo lee de disco o usa el fallback |
| `save(nombre)` | Programa un guardado en **1 s** (debounce); reinicia el temporizador si ya había uno |
| `flush(nombre)` | Guarda **ya** (cancela el temporizador) |
| `flushAll()` | `flush` de todo lo cargado — para el apagado |
| `readJson(nombre, fallback)` | Lee de disco; si no existe devuelve el fallback sin avisar; si está corrupto, avisa y devuelve el fallback |
| `writeJsonAtomic(nombre, data)` | Escribe `<archivo>.json.tmp` y hace `rename` |

## Garantías
- **Atomicidad**: un corte a mitad de escritura deja el archivo anterior intacto (el `.tmp` queda huérfano como mucho).
- **Tolerancia a corrupción**: no tumba el arranque.
- **Menos I/O**: ráfagas de cambios → una escritura.

## Cosas a tener en cuenta
- Tras `load`, **mutar el objeto** y llamar a `save`; no reasignar la variable local (la caché guarda la referencia original). Por eso `persistQueues` vacía y rellena el mismo objeto en vez de sustituirlo.
- Un JSON corrupto se sobrescribirá en el siguiente guardado (se pierde su contenido).
- Sin bloqueo entre procesos: está pensado para **una sola instancia** ([[ADR-007 Candado de instancia única]]).

## Tests
`test/store.test.js` usa un `DATA_DIR` temporal (`fs.mkdtempSync`): round-trip, fallback ante JSON inválido, atomicidad, `flushAll`.

Esquemas de los archivos: [[Archivos de datos]] · Usado por: [[lib - player]], [[lib - library]], [[Comandos de administración]].
