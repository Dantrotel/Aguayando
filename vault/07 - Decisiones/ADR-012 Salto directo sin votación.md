---
tags: [decision, ux, permisos]
status: aceptada
date: 2026-10-10
---

# ADR-012 · Salto directo sin votación

**Estado:** aceptada (a petición del usuario). Sustituye la regla de voto-skip de `[[ADR-011 Rol DJ y voto-skip]]`.

## Contexto
`/skip` y el botón ⏭️ del panel no saltaban directo: con **3 o más oyentes** hacían falta `floor(oyentes/2) + 1` votos (`registerSkipVote`, votos en `queue.skipVotes`, caducos al cambiar de pista). El usuario indicó que **el salto no debe ser por votación**.

Verificado: el mecanismo solo estaba probado con mocks (`test/skipvote.test.js`); nunca se había usado en vivo.

## Decisión
- `/skip` (`commands/skip.js`) y el botón ⏭️ (`lib/ui.js`) llaman a **`skip(guildId, canal)`** directamente: sin contar oyentes ni votos, respuesta «⏭️ Canción saltada.».
- Se elimina `registerSkipVote` y el estado `queue.skipVotes` (efímero, no persistido → nada que migrar ni borrar de `.data/`).
- **Se conserva la comprobación de canal**: `/skip` exige estar en el canal de voz del bot, con el mismo criterio que los botones (`member.voice.channelId` vs `queue.channel.id`).
- El **rol DJ** no cambia: con `djRoleId` configurado y 2+ oyentes, un no-DJ sigue sin poder saltar (`djOnly` en `/skip` y `DJ_ACTIONS` en el panel).
- `test/skipvote.test.js` se sustituye por `test/skip.test.js` (salto directo con 5 oyentes, canal equivocado, sin nada reproduciéndose).

## Consecuencias
**Positivas**
- Saltar es inmediato: cero fricción y un estado menos en la cola.
- `/skip` pasa a tener test de `execute` (antes solo se probaba `registerSkipVote`).

**Negativas / a recordar**
- Cualquier oyente puede saltar la canción de otro; lo único que lo frena es el rol DJ, si el servidor lo configuró.
- La defensa contra «saltar desde otro canal» existe en `/skip` y en los botones, pero **no** en el resto de slash commands → [[Deuda técnica]].

## Alternativas descartadas
- Mantener el voto solo con 3+ oyentes: rechazado explícitamente por el usuario.
- Dejar `registerSkipVote` sin usar («por si acaso»): código muerto y una función de más que mantener.
- Quitar también la comprobación de canal en `/skip`: sería una regresión (ya existía) y dejaría `/skip` menos estricto que el resto de acciones del panel.

## Relacionado
`[[ADR-011 Rol DJ y voto-skip]]` · `[[Comandos de reproducción]]` · `[[Panel de control]]` · `[[lib - player]]`
