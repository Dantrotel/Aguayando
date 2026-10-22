---
tags: [decision, ux, permisos]
status: aceptada
date: 2026-10-07
updated: 2026-10-10
---

# ADR-011 · Rol DJ y voto-skip para los comandos fuertes

**Estado:** aceptada (reglas acordadas con el usuario). La regla de **voto-skip** quedó **sustituida** por `[[ADR-012 Salto directo sin votación]]` (2026-10-10); la de **rol DJ** sigue vigente.

## Contexto
Cualquier miembro con acceso al canal de texto podía parar la música de los demás o saltar canciones ajenas. El usuario pidió un rol DJ **opcional** y, más adelante, que saltar fuera democrático:

- Rol DJ: si el servidor configura uno y hay **2 o más oyentes**, los comandos fuertes pasan a ser solo de DJ.
- Voto-skip: con **≥ 3 oyentes**, saltar exige mayoría *(hoy retirado → [[ADR-012 Salto directo sin votación]])*.

Ambas reglas están pensadas para **no molestar** en uso individual: sin rol configurado, o con 1 oyente, nada cambia.

## Decisión

### Rol DJ (`lib/dj.js`)
- Flag por comando: `djOnly: true` (lista cerrada: `stop`, `skip`, `volume`, `clear`, `loop`; se ampliará con `filter` en la Fase C).
- `checkDj(member, guildId, channel)` devuelve `null` (puede) o un mensaje de error. Restringe **solo si** hay `djRoleId` configurado **y** `countListeners(channel) ≥ 2`.
- Pasa quien tenga el rol o el permiso **Gestionar servidor**.
- Se aplica en dos sitios: [[events - interactionCreate]] (slash, vía el flag) y [[lib - ui]] (acciones fuertes del panel: `skip`, `stop`, `loop`, `prev`).
- La lista exacta está congelada en `test/commands.test.js` para que no crezca sin querer.

### Voto-skip (`registerSkipVote` en `lib/player.js`) — ⚠️ retirado, ver [[ADR-012 Salto directo sin votación]]
- **< 3 oyentes** → salta directo (comportamiento clásico).
- **≥ 3 oyentes** → mayoría estricta: `necesarios = floor(oyentes / 2) + 1` (3 → 2 votos, 4 → 3 votos).
- Los votos viven en `queue.skipVotes` (`Set<userId>`, **no** se persiste) y se limpian en `onTrackEnd`: cambiar de pista caduca la votación.
- Quien no está en el canal del bot no cuenta (`reason: 'wrong-channel'`).
- `/skip` y el botón ⏭️ comparten los mismos votos y responden «🗳️ … x/y».

## Consecuencias
**Positivas**
- Sin configuración, el comportamiento es idéntico al anterior (nadie nota el cambio).
- La regla de DJ vive en **un** módulo pequeño y testeable, no repartida por comandos.
- La votación es estado efímero por servidor: nada que persistir ni migrar.

**Negativas / a recordar**
- `/skip` con `djOnly` significa que, con rol DJ configurado, un no-DJ no puede saltar. Es coherente con «saltar es comando fuerte», pero conviene recordarlo.
- Los slash commands **no** comprueban estar en el mismo canal que el bot: con el voto-skip eso lo hacía `registerSkipVote`, y tras [[ADR-012 Salto directo sin votación]] la comprobación se ha movido a `commands/skip.js` (`/skip` y botones sí; el resto de slash, no) → [[Deuda técnica]].
- Con el bot **desconectado** (`queue.channel = null`) no hay oyentes que contar, así que el salto es directo: es el caso de una cola restaurada sin reproducir.

## Alternativas descartadas
- Voto siempre (incluso con 1 oyente): fricción innecesaria para el uso individual.
- Umbral fijo de votos (p. ej. 2): no escala con el tamaño del canal.
- Persistir los votos: se caducan con la pista, no aporta nada.

## Relacionado
`[[lib - dj]]` · `[[Referencia de comandos]]` · `[[Panel de control]]` · `[[lib - player]]`
