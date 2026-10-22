---
tags: [datos, persistencia]
updated: 2026-10-21
---

# Archivos de datos (`.data/`)

Carpeta configurable con `DATA_DIR` (por defecto `.data/` en la raíz). Está en `.gitignore`: **no se versiona**. Todo se escribe con [[lib - store]] (atómico + debounce de 1 s). Contexto en [[Persistencia y reanudación]].

## `guilds.json` — ajustes por servidor
```jsonc
{
  "<guildId>": {
    "volume": 1,            // 0..2
    "loop": "off",          // off | track | queue
    "autoplay": false,
    "djMode": false,        // sesión DJ activa (si se activó)
    "djUserId": "789",      // biblioteca que alimenta la sesión (si se activó)
    "textChannelId": "123", // canal del panel (o null)
    "djRoleId": "456"       // solo si se configuró con /settings dj
  }
}
```
Escriben: `persistGuild` ([[lib - player]], **fusiona**) y [[Comandos de administración]].

## `queues.json` — colas reanudables
```jsonc
{
  "<guildId>": {
    "current": { "title": "…", "url": "…", "duration": 226, "requestedBy": "789" },
    "songs":   [ { "title": "…", "url": "…", "duration": 180, "requestedBy": null } ],
    "positionMs": 83000,         // posición real (incluye el seek de arranque)
    "voiceChannelId": "111",
    "textChannelId": "222",
    "volume": 1,
    "loop": "off",
    "autoplay": false,
    "djMode": false,
    "djUserId": "789",
    "djPicked": [ "https://youtu.be/…" ], // últimas urls pinchadas por la sesión (máx. 50)
    "savedAt": 1760000000000     // epoch ms; se compara con RESUME_MAX_AGE_H
  }
}
```
Solo contiene servidores con algo que reproducir. Se reescribe entero en cada `persistQueues()` (cambios de cola, inicio de pista, cada 10 s y al apagar). Un servidor que se detiene o queda inactivo **desaparece** del archivo.

## `history.json` — historial por servidor
```jsonc
{ "<guildId>": [ { "title": "…", "url": "…", "duration": 226, "requestedBy": "789" } ] }
```
Máximo 50 entradas por servidor; no se duplican entradas consecutivas iguales.

## `library.json` — biblioteca de usuario
```jsonc
{
  "users":     { "<userId>": { "favs": [ { "title": "…", "url": "…", "duration": 226 } ] } },
  "playlists": { "<userId>": { "<nombre>": [ { "title": "…", "url": "…", "duration": 226, "requestedBy": "…" } ] } }
}
```
Ver [[lib - library]].

## Operaciones útiles
| Quiero… | Haz esto |
|---|---|
| Copia de seguridad | Copia la carpeta `.data/` (con el bot parado o tras Ctrl+C) |
| Resetear todo | Para el bot y borra `.data/` |
| Quitar una cola atascada | Borra su entrada de `queues.json` con el bot parado, o `/stop` |
| Cambiar de sitio | `DATA_DIR=/ruta/absoluta` |

## Advertencias
- Un JSON corrupto se ignora (se usa el valor por defecto) y **se sobrescribirá** en el siguiente guardado.
- No hay control de concurrencia entre procesos: una sola instancia ([[ADR-007 Candado de instancia única]]).
- Los archivos `*.json.tmp` son restos de una escritura interrumpida; se pueden borrar.

Ver: [[ADR-004 Persistencia JSON atómica]] · [[Variables de entorno]]
