---
tags: [comandos, admin]
updated: 2026-10-21
---

# Comandos de administración

## `/settings`
Ajustes **por servidor**. Por defecto solo lo ve y usa quien tenga el permiso **Gestionar servidor** (`setDefaultMemberPermissions(ManageGuild)`; los administradores pueden cambiarlo desde Discord → Integraciones).

| Subcomando | Opción | Efecto |
|---|---|---|
| `volumen` | `nivel` 0–200 | Volumen por defecto; si hay cola activa también lo aplica ya |
| `loop` | `modo` | Repetición por defecto; si hay cola activa también la aplica |
| `autoplay` | `estado` on/off | Igual que `/autoplay` |
| `dj` | `rol` (opcional) | Guarda el rol de DJ; sin rol, lo elimina |
| `ver` | — | Embed con volumen, loop, autoplay y rol DJ |

Todo se guarda en `guilds.json` ([[Archivos de datos]]) y se carga al crear la cola de ese servidor.

> [!success] El rol de DJ se aplica desde la Fase D
> `/settings dj` guarda el rol en `guilds.json`; [[events - interactionCreate]] y el panel lo comprueban con `checkDj` de [[lib - dj]]: con rol configurado y **2+ oyentes**, solo DJ/moderador puede `stop`, `skip`, `volume`, `clear`, `loop` → [[ADR-011 Rol DJ y voto-skip]]. Con 1 oyente o sin rol, cualquiera.

> [!note] Persistencia
> El rol se guarda en la misma entrada que volumen/loop/autoplay. `persistGuild` **fusiona** en lugar de reemplazar, para no borrarlo (bug corregido el 2026-10-07, con test).

## Permisos del bot necesarios
*Connect*, *Speak*, *View Channels*, *Send Messages*, *Use Slash Commands* (ver [[Puesta en marcha]]).

Relacionados: [[Comandos de audio]] · [[lib - player]] · [[lib - store]]
