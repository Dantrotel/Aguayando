---
tags: [adr, persistencia]
status: aceptada
date: 2026-10-07
---

# ADR-004 · Persistencia en JSON atómico

**Estado:** aceptada (revisable si el volumen de datos crece)

## Contexto
Todo el estado se perdía al reiniciar. Hacía falta persistir ajustes, playlists, favoritos, historial y colas, y el proyecto se ejecuta en el PC del usuario (Windows), con posibilidad de pasar a un servidor.

## Decisión
Archivos **JSON en `.data/`**, gestionados solo por `lib/store.js`:
- **Escritura atómica** (`.tmp` + `rename`): un corte no corrompe el archivo anterior.
- **Escritura diferida** de 1 s (*debounce*) y `flushAll()` en el apagado.
- Caché en memoria; tolerancia a JSON corrupto (aviso + valor por defecto).
- Ubicación configurable con `DATA_DIR` (útil para un volumen de Docker).

Recomendación de partida: JSON sin dependencias en vez de SQLite.

## Consecuencias
**Positivas**: cero dependencias nativas, portable (Windows/Linux), legible y editable a mano, fácil de copiar.
**Negativas**: sin consultas ni índices, sin control de concurrencia entre procesos, un archivo corrupto se sobrescribe al guardar, `queues.json` se reescribe entero.

## Cuándo reconsiderar
Cientos de miles de registros, consultas complejas o varias instancias. Migrar sería sencillo porque **todo el acceso está aislado** en [[lib - store]] y [[lib - library]].

## Alternativas descartadas
- **SQLite (`better-sqlite3`)**: más robusto a escala pero con dependencia nativa; innecesario hoy.
- Guardar solo ajustes (sin cola): se eligió también persistir la cola para poder **reanudar** → [[Persistencia y reanudación]].

Relacionado: [[Archivos de datos]] · [[ADR-009 Apagado que guarda antes de destruir]]
