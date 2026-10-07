---
tags: [arquitectura, voz]
updated: 2026-10-07
---

# Ciclo de vida de la voz

Implementado en [[lib - player]] (`connectToChannel`, `destroyQueue`, `scheduleIdleDisconnect`, `setChannelEmpty`).

## Constantes
| Constante | Valor | Significado |
|---|---|---|
| `IDLE_DISCONNECT_MS` | 30 000 | Sin canciones → se desconecta a los 30 s |
| `EMPTY_CHANNEL_MS` | 15 000 | Sin humanos en el canal → se desconecta a los 15 s |
| `RECONNECT_TIMEOUT_MS` | 8 000 | Tiempo máximo para reconectar tras `Disconnected` |

## Conexión
`joinVoiceChannel` se llama de forma perezosa en `playCurrent` (solo si `queue.connection` es nulo). El player de la cola se suscribe a la conexión.

## Estados vigilados
```mermaid
stateDiagram-v2
  [*] --> Ready
  Ready --> Disconnected: red / movido / expulsado
  Disconnected --> Signalling: reconecta (≤ 8 s)
  Disconnected --> Destruida: no reconecta
  Signalling --> Ready
  Ready --> Destruida: stop / inactividad / canal vacío
  Destruida --> [*]
```
- **`Disconnected`**: espera a `Signalling` o `Connecting` (lo que ocurra primero, 8 s). Si no ocurre, `destroyQueue`.
- **`Destroyed`**: si la cola sigue en el mapa, la destruye.

## Desconexiones automáticas
| Disparador | Dónde | Efecto |
|---|---|---|
| Cola vacía tras terminar | `onTrackEnd` → `scheduleIdleDisconnect` | `destroyQueue` a los 30 s |
| Canal sin humanos | `VoiceStateUpdate` en [[index]] → `setChannelEmpty` | `destroyQueue` a los 15 s; se cancela si vuelve alguien |
| `/stop` o botón ⏹️ | [[Comandos de reproducción]] / [[lib - ui]] | `destroyQueue` inmediato |
| Conexión perdida | `Disconnected` sin recuperar | `destroyQueue` |

`destroyQueue` borra primero la cola del mapa (evita recursión con el evento `Destroyed`), limpia temporizadores, mata procesos hijos, cierra la precarga, destruye la conexión y persiste.

## Recordatorio: DAVE
Desde marzo de 2026 la conexión usa cifrado E2EE (DAVE). Sin `@discordjs/voice` ≥ 0.19 el bot entra pero no se oye → [[ADR-008 DAVE y voice 0.19]].

Ver también: [[Flujo de reproducción]] · [[Estado de la cola]]
