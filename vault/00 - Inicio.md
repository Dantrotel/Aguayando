---
tags: [inicio, moc]
aliases: [Inicio, Home, Índice]
updated: 2026-10-22
---

# 🎵 Bot de Música — Vault del proyecto

Documentación completa del bot de música para Discord. Está escrita para abrirse con **Obsidian** (`Open folder as vault` → carpeta `vault/`), pero es Markdown estándar y se lee en cualquier editor.

> [!tip] Si llegas nuevo
> Empieza por [[Descripción del proyecto]], sigue con [[Puesta en marcha]] y mira el [[Mapa de módulos]].

> [!info] Fuente de verdad rápida
> El resumen operativo (estado, gotchas, deuda) vive en `MEMORY.md` en la raíz del repo. Este vault es el detalle. Ver [[Cómo mantener este vault]].

## 01 · Visión general
- [[Descripción del proyecto]] — qué es y qué hace
- [[Stack y dependencias]] — tecnologías y versiones
- [[Puesta en marcha]] — instalar, configurar y arrancar

## 02 · Arquitectura
- [[Mapa de módulos]] — diagrama y responsabilidades
- [[Flujo de reproducción]] — de `/play` al audio
- [[Ciclo de vida de la voz]] — conexión, reconexión, desconexión
- [[Estado de la cola]] — el objeto `queue` campo a campo
- [[Persistencia y reanudación]] — qué se guarda y cómo se retoma
- [[Panel de control]] — embed y botones

## 03 · Módulos (código)
[[index]] · [[config]] · [[lib - player]] · [[lib - ytdlp]] · [[lib - store]] · [[lib - library]] · [[lib - djmode]] · [[lib - transition]] · [[lib - bpm]] · [[lib - filters]] · [[lib - dj]] · [[lib - ui]] · [[lib - format]] · [[lib - logger]] · [[lib - commands]] · [[events - interactionCreate]] · [[deploy-commands]]

## 04 · Comandos
- [[Referencia de comandos]] — tabla completa
- [[Comandos de reproducción]] · [[Comandos de cola]] · [[Comandos de audio]] · [[Comandos de biblioteca]] · [[Comandos de administración]]

## 05 · Datos y configuración
- [[Archivos de datos]] — esquemas de `.data/`
- [[Variables de entorno]]

## 06 · Operaciones
- [[Guía de desarrollo]] · [[Calidad y CI]] · [[Ejecución y despliegue]] · [[Solución de problemas]]

## 07 · Decisiones (ADR)
[[ADR-001 yt-dlp como backend]] · [[ADR-002 Opus directo sin FFmpeg]] · [[ADR-003 Reintentos ante 403]] · [[ADR-004 Persistencia JSON atómica]] · [[ADR-005 Cola con current y songs]] · [[ADR-006 Autoplay opt-in]] · [[ADR-007 Candado de instancia única]] · [[ADR-008 DAVE y voice 0.19]] · [[ADR-009 Apagado que guarda antes de destruir]] · [[ADR-010 Componentes por prefijo]] · [[ADR-011 Rol DJ y voto-skip]] · [[ADR-012 Salto directo sin votación]] · [[ADR-013 Modo DJ sin locución]] · [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]]

## 08 · Proyecto
- [[Historial de fases]] — qué se hizo y cuándo
- [[Roadmap]] — qué falta
- [[Deuda técnica]] — bugs y limitaciones conocidas
- [[Glosario]]
- [[2026-10-07 Sesión inicial]] — bitácora

## 99 · Plantillas
[[Plantilla ADR]] · [[Plantilla de sesión]] · [[Cómo mantener este vault]]

---
## Estado en una mirada

| Aspecto | Valor |
|---|---|
| Comandos | 22 |
| Tests | 119 (`node:test`) |
| Node requerido | ≥ 22.12 |
| Fases completadas | 1–5, A, B, D + modo DJ y transiciones de DJ |
| Siguiente | Probar en vivo djMode/cruces → Fase C (filtros + seek) — ver [[Roadmap]] |
