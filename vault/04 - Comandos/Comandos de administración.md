---
tags: [comandos, admin]
updated: 2026-10-07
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

> [!warning] El rol de DJ aún no se aplica
> `/settings dj` **solo almacena** el rol. Ningún comando ni botón lo comprueba todavía. Está previsto en la Fase D: con rol configurado y 2+ oyentes, solo el DJ usaría `stop`, `skip`, `volume`, `clear`, `loop`… → [[Roadmap]], [[Deuda técnica]].

> [!note] Persistencia
> El rol se guarda en la misma entrada que volumen/loop/autoplay. `persistGuild` **fusiona** en lugar de reemplazar, para no borrarlo (bug corregido el 2026-10-07, con test).

## Permisos del bot necesarios
*Connect*, *Speak*, *View Channels*, *Send Messages*, *Use Slash Commands* (ver [[Puesta en marcha]]).

Relacionados: [[Comandos de audio]] · [[lib - player]] · [[lib - store]]
