---
tags: [vision, dependencias]
updated: 2026-10-07
---

# Stack y dependencias

## Runtime
| Componente | Versión | Notas |
|---|---|---|
| Node.js | **≥ 22.12** | Lo exige `@discordjs/voice` 0.19.2. Declarado en `engines` y en el CI. Desarrollado con v24.19. |
| yt-dlp | 2026.08.19 (usada) | Binario externo en el `PATH`. Mantenerlo actualizado. |
| FFmpeg | 9.0.2 (usada) | Binario externo en el `PATH`. Solo para seek/volumen/formatos no-Opus. |

## Dependencias de producción (`package.json`)
| Paquete | Rango | Para qué |
|---|---|---|
| `discord.js` | ^14.16.3 (instalada 14.27.0) | Cliente, slash commands, embeds, botones |
| `@discordjs/voice` | ^0.19.2 | Conexión de voz, reproductor, **DAVE** |
| `dotenv` | ^16.4.5 | Carga de `.env` |
| `libsodium-wrappers` | ^0.7.15 | Cifrado de voz |
| `opusscript` | ^0.0.8 | Codec Opus en JS (sin binarios nativos) |

`@snazzah/davey` llega como dependencia transitiva de `@discordjs/voice` y es la que implementa DAVE.

## Dependencias de desarrollo
| Paquete | Para qué |
|---|---|
| `eslint` ^9 + `globals` | Linter (flat config `eslint.config.js`) |
| `prettier` ^3 | Formato (`.prettierrc.json`) |

Los tests usan el runner nativo `node:test` — **sin dependencias**.

## Dependencias eliminadas (y por qué)
- `@distube/ytdl-core` y `yt-search`: sustituidos por `yt-dlp` → [[ADR-001 yt-dlp como backend]]. Su retirada quitó 73 paquetes y 4 vulnerabilidades altas.

## Cómo comprobar el entorno de voz
```js
const { generateDependencyReport } = require('@discordjs/voice');
console.log(generateDependencyReport());
```
Debe aparecer la sección **`DAVE Libraries`**. Si no aparece, el bot entrará al canal pero sonará mudo → [[Solución de problemas]].

Relacionado: [[Puesta en marcha]] · [[ADR-008 DAVE y voice 0.19]]
