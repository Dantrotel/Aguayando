---
tags: [modulo, dj]
file: lib/dj.js
updated: 2026-10-10
---

# `lib/dj.js`

Rol de DJ: decide quién puede usar los comandos **fuertes**. Decisiones en [[ADR-011 Rol DJ y voto-skip]].

## La regla (acordada con el usuario)
Solo restringe si se cumplen **las dos** cosas:
1. El servidor tiene `djRoleId` configurado (`/settings dj`, guardado en `guilds.json`).
2. Hay **2 o más oyentes humanos** en el canal de voz.

Con 1 oyente o sin rol configurado, cualquiera puede. Para comprobarlo no hace falta red ni `Interaction`: lee de `store` y del canal.

## Exporta
| Función | Qué hace |
|---|---|
| `djRoleId(guildId)` | Rol configurado o `null` |
| `countListeners(channel)` | Oyentes **humanos** de un canal (ignora bots); `0` si no hay canal |
| `hasDjRole(member, guildId)` | `true` si tiene el rol, si no hay rol configurado, o si tiene **Gestionar servidor** |
| `checkDj(member, guildId, channel)` | `null` (puede) o mensaje de error si no |

```js
const error = checkDj(member, guildId, member.voice.channel);
if (error) return interaction.reply({ content: error, flags: MessageFlags.Ephemeral });
```

## Quién lo usa
- [[events - interactionCreate]] — aplica el flag `djOnly` del comando.
- [[lib - ui]] — comprueba las acciones fuertes del panel (`skip`, `stop`, `loop`, `prev`).

> [!note] `countListeners` antes lo usaba también `lib/player` (voto-skip). Desde el 2026-10-10 el salto es directo y la función solo la consume este módulo → [[ADR-012 Salto directo sin votación]].

Los comandos marcados con `djOnly: true` son exactamente `stop`, `skip`, `volume`, `clear` y `loop` (lista fijada en `test/commands.test.js`; `filter` se unirá en la Fase C).

Los moderadores (permiso **Gestionar servidor**) siempre pasan.

Ver: [[Referencia de comandos]] · [[Deuda técnica]]
