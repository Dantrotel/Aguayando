---
tags: [adr, voz]
status: aceptada
date: 2026-10-06
---

# ADR-008 · DAVE y `@discordjs/voice` ≥ 0.19

**Estado:** aceptada

## Contexto
Tras arreglar el audio, el usuario informó de que **«sigue sin sonar»**: el bot entraba al canal pero no se oía. `generateDependencyReport()` mostraba `@discordjs/voice 0.18.0` y **ninguna sección «DAVE»**.

La investigación (documentación de Discord y la guía de discord.js) indica que desde el **1 de marzo de 2026** Discord exige el protocolo **DAVE** (cifrado extremo a extremo de audio/vídeo) para participar en llamadas; los clientes sin él son rechazados o quedan sin audio. `@discordjs/voice` incorpora DAVE desde la 0.19 mediante `@snazzah/davey`.

> [!note] Qué está verificado y qué se infirió
> Verificado: la versión instalada no tenía librería DAVE, y 0.19.2 la trae como dependencia (`@snazzah/davey` 0.1.12). **Inferido** (no se pudo aislar con una prueba): que esa fuera la causa única del silencio. Tras actualizar, los registros mostraron canciones reproduciéndose (`Reproduciendo: …`), pero el usuario no confirmó explícitamente el audio.

## Decisión
Actualizar a **`@discordjs/voice@0.19.2`** (que exige **Node ≥ 22.12**) y fijarlo: «no bajar de 0.19». Se añadió `engines.node >= 22.12.0` a `package.json` y el CI pasó a Node 22.

## Consecuencias
- Requisito de **Node 22.12+** (un Node 20 no sirve).
- Hay que vigilar nuevas versiones de `@discordjs/voice` y `@snazzah/davey` (hubo incidencias abiertas con 0.19 y *recibir* audio, que **no** afectan a este bot porque solo envía).
- Comprobación rápida del entorno: `generateDependencyReport()` debe listar `DAVE Libraries`.

Relacionado: [[Stack y dependencias]] · [[Ciclo de vida de la voz]] · [[Solución de problemas]]
