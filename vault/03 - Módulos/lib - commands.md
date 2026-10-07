---
tags: [modulo, comandos]
file: lib/commands.js
updated: 2026-10-07
---

# `lib/commands.js`

Cargador dinámico de comandos. `loadCommands()` lee `commands/*.js` y devuelve un `Map` nombre → módulo.

## Contrato de un comando
```js
module.exports = {
  category: 'Reproducción',                // obligatoria: grupo en el que /help lo lista
  data: new SlashCommandBuilder()...,      // obligatorio
  async execute(interaction) { ... },      // obligatorio
  async autocomplete(interaction) { ... }, // opcional
  requiresQueue: true,                     // opcional
  allowOutsideVoice: true,                 // opcional: no exige canal de voz (ej. /help)
};
```
Los módulos sin `data` o sin `execute` se **ignoran con un aviso**.

Categorías válidas (orden en `/help`): `Reproducción`, `Cola`, `Audio`, `Biblioteca`, `Administración`, `General`.

- `requiresQueue: true` → [[events - interactionCreate]] rechaza el comando si no hay `queue.current`.
- `allowOutsideVoice: true` → [[events - interactionCreate]] no exige canal de voz (solo lo usa `/help`; el resto sí lo exige).
- `autocomplete` → se invoca para interacciones de autocompletado de ese comando.

El test `test/commands.test.js` verifica el contrato (data, execute, nombre único y categoría) para todos los comandos.

## Añadir un comando (receta)
1. Crea `commands/miComando.js` con el contrato anterior.
2. `npm run deploy` para registrarlo en Discord ([[deploy-commands]]).
3. Reinicia el bot.
4. Documéntalo en [[Referencia de comandos]] y en la nota de su grupo.

Lo usan [[index]] (para ejecutar) y [[deploy-commands]] (para registrar): es la **única fuente de verdad** de los comandos.

Ver: [[Guía de desarrollo]]
