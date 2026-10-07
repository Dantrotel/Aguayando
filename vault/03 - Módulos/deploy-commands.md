---
tags: [modulo, operaciones]
file: deploy-commands.js
updated: 2026-10-07
---

# `deploy-commands.js`

Script independiente (`npm run deploy`) que **registra los slash commands** en Discord.

## Qué hace
1. `require('dotenv').config()`.
2. `loadCommands()` ([[lib - commands]]) → `data.toJSON()` de cada comando.
3. `PUT` a `Routes.applicationCommands(CLIENT_ID)` con todos ellos (registro **global**).

Es un `PUT` completo: lo que no esté en `commands/` **deja de existir** en Discord.

## Cuándo ejecutarlo
- La primera vez.
- Al **añadir, quitar o renombrar** un comando.
- Al cambiar sus opciones (nombre, descripción, choices, `setAutocomplete`, permisos por defecto).

**No** hace falta si solo cambias la lógica de `execute`.

## Salida
```
[INFO] Comandos cargados: autoplay, clear, fav, ...
Registrando comandos...
Comandos registrados correctamente.
```

## Requisitos
`DISCORD_TOKEN` y `CLIENT_ID` en `.env`. No necesita que el bot esté arrancado.

Ver: [[Puesta en marcha]] · [[Referencia de comandos]]
