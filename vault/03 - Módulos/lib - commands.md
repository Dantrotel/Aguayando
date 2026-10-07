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
  djOnly: true,                            // opcional: solo DJ (ver lib/dj)
  allowOutsideVoice: true,                 // opcional: no exige canal de voz (/help, /status)
  examples: ['/play cancion:una rola'],    // opcional: ejemplos que muestra /help comando:<nombre>
  async handleButton(interaction) { ... }, // opcional: atiende sus propios botones "miComando:..."
  async handleSelect(interaction) { ... }, // opcional: atiende sus menús "miComando:..."
};
```
Los módulos sin `data` o sin `execute` se **ignoran con un aviso**.

Categorías válidas (orden en `/help`): `Reproducción`, `Cola`, `Audio`, `Biblioteca`, `Administración`, `General`.

- `requiresQueue: true` → [[events - interactionCreate]] rechaza el comando si no hay `queue.current`.
- `djOnly: true` → [[events - interactionCreate]] aplica `checkDj` (lista cerrada: `stop`, `skip`, `volume`, `clear`, `loop`).
- `allowOutsideVoice: true` → no exige canal de voz (lo usan `/help` y `/status`; el resto sí).
- `autocomplete` → se invoca para interacciones de autocompletado de ese comando.
- `examples: ['/comando opcion:valor']` → los ejemplos que muestra `/help comando:<nombre>`; si un comando sin argumentos no tiene, se usa el propio comando como ejemplo. Un comando con argumentos **debe** declararlos (lo verifica `test/commands.test.js`).
- `handleButton` / `handleSelect` → si el prefijo del `customId` es el nombre del comando, [[events - interactionCreate]] les pasa el componente → [[ADR-010 Componentes por prefijo]].

El test `test/commands.test.js` verifica el contrato (data, execute, nombre único, categoría, formato de `examples`) y que la lista `djOnly` sea exactamente la acordada.

## Añadir un comando (receta)
1. Crea `commands/miComando.js` con el contrato anterior.
2. `npm run deploy` para registrarlo en Discord ([[deploy-commands]]).
3. Reinicia el bot.
4. Documéntalo en [[Referencia de comandos]] y en la nota de su grupo.

Lo usan [[index]] (para ejecutar) y [[deploy-commands]] (para registrar): es la **única fuente de verdad** de los comandos.

Ver: [[Guía de desarrollo]]
