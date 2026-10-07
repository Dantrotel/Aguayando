---
tags: [modulo, utilidad]
file: lib/logger.js
updated: 2026-10-07
---

# `lib/logger.js`

Logger mínimo con niveles y marca de tiempo ISO.

## API
`info`, `warn`, `error`, `debug` (+ `DEBUG`, booleano).

Formato: `2026-10-07T05:13:19.597Z [INFO] mensaje`.

| Nivel | Salida |
|---|---|
| `info` | `console.log` |
| `warn` | `console.warn` |
| `error` | `console.error` |
| `debug` | `console.log`, **solo si `DEBUG=true`** |

`DEBUG` se evalúa **al cargar el módulo**: `String(process.env.DEBUG).toLowerCase() === 'true'`. Por eso `dotenv` debe cargarse antes ([[index]]).

Qué se registra en `debug`: errores de render del panel, precargas, fallos de autocompletado, fallo del autoplay.

Ver [[Variables de entorno]] · [[Solución de problemas]].
