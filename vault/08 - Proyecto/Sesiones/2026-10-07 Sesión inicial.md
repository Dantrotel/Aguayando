---
tags: [sesion, bitacora]
date: 2026-10-07
updated: 2026-10-07
---

# Sesión inicial · 2026-10-06 → 2026-10-07

Bitácora de la primera jornada de trabajo (de un bot que no sonaba a un proyecto documentado).

## Petición inicial
«Mi bot no suena cuando le paso una canción» — error `unable to write data: [Errno 32] Broken pipe` de yt-dlp.

## Línea temporal
1. **Diagnóstico del `Broken pipe`**: reproducido; causa en FFmpeg con `-analyzeduration 0` → [[ADR-002 Opus directo sin FFmpeg]].
2. **403 de YouTube** al reproducir → reintentos → [[ADR-003 Reintentos ante 403]].
3. **`10062 Unknown interaction`** → dos instancias → [[ADR-007 Candado de instancia única]].
4. **«Sigue sin sonar»** → DAVE → actualización a `@discordjs/voice` 0.19.2 → [[ADR-008 DAVE y voice 0.19]].
5. Revisión del bot y plan de mejoras por fases; el usuario eligió el alcance completo.
6. Ejecución de las fases **1 → 5, A y B** → [[Historial de fases]].
7. Planificación de lo siguiente (Fase D/C/E/F) con decisiones de producto → [[Roadmap]].
8. **Cierre**: `MEMORY.md`, este vault y un README profesional. Al documentar se encontraron y corrigieron 7 fallos (ver abajo).

## Decisiones de producto tomadas
- JSON atómico para persistencia; Docker al final; autoplay opt-in; rol DJ opcional (restringe con 2+ oyentes); filtros por menú y un solo filtro a la vez.
- Se aceptan dependencias nuevas si aportan valor.
- Despliegue actual: el PC del usuario (Windows); servidor «si el proyecto crece».

## Lo que se aprendió (útil para el futuro)
- **Probar flujos completos, no solo piezas.** Tres de los siete fallos del cierre (apagado, `persistGuild`, `/volume`) tenían tests de las piezas que pasaban y fallaban en conjunto.
- **Documentar es una forma de revisión de código**: al explicar cada función por escrito aparecieron los fallos.
- Un mock/`player` falso en tests permite probar decisiones de estado sin voz real.
- Mantener separado lo **verificado en vivo** de lo **solo probado con mocks** evita afirmar de más → [[Deuda técnica]].

## Estado al cerrar
| Aspecto | Valor |
|---|---|
| Comandos | 19 |
| Tests | 42 |
| Lint / formato | Limpios |
| Bot | Detenido al terminar la sesión (se arranca con `npm start`) |
| Pendiente inmediato | Probar en Discord lo no verificado y arreglar la cola inerte → [[Roadmap]] |

## Siguiente sesión (sugerencia)
1. Arranca `npm start`, entra a un canal de voz y prueba: `/play`, botones del panel, `/volume 50`, `/autoplay on`, `/playlist save`, y **Ctrl+C + reinicio con alguien en el canal** (reanudación).
2. Anota lo que falle en [[Deuda técnica]].
3. Cierra los puntos 1–3 de «Primero» del [[Roadmap]] y empieza la Fase D.

Plantilla para nuevas sesiones: [[Plantilla de sesión]].
