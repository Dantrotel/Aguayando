---
tags: [arquitectura]
aliases: [Arquitectura, Módulos]
updated: 2026-10-22
---

# Mapa de módulos

```mermaid
flowchart TD
  subgraph Entrada
    IDX[index.js]
    CFG[config.js]
    DEP[deploy-commands.js]
  end

  subgraph Eventos
    EIC[events/interactionCreate.js]
  end

  subgraph Comandos["commands/*.js (22)"]
    CMD[play · skip · queue · volume · status · settings ...]
  end

  subgraph Núcleo["lib/"]
    PL[player.js]
    YT[ytdlp.js]
    UI[ui.js]
    ST[store.js]
    LB[library.js]
    DJM[djmode.js]
    DJ[dj.js]
    TR[transition.js]
    BPM[bpm.js]
    FL[filters.js]
    CM[commands.js]
    FM[format.js]
    LG[logger.js]
  end

  subgraph Externo
    YTDLP[(yt-dlp)]
    FF[(ffmpeg)]
    DC[(Discord API / Voz)]
    DATA[(.data/*.json)]
  end

  IDX --> CFG
  IDX --> CM
  IDX --> EIC
  IDX --> PL
  DEP --> CM
  EIC --> CMD
  EIC --> UI
  EIC --> DJ
  CMD --> PL
  CMD --> YT
  CMD --> LB
  CMD --> DJM
  UI --> DJ
  UI --> PL
  PL --> DJM
  PL --> YT
  PL --> TR
  PL --> BPM
  TR --> FL
  TR --> YT
  BPM --> YT
  BPM --> FL
  PL --> ST
  LB --> ST
  YT --> YTDLP
  YT --> FF
  PL --> DC
  ST --> DATA
  PL -. notifyUpdate .-> UI
```

## Responsabilidades (una línea por módulo)
| Módulo | Responsabilidad |
|---|---|
| [[index]] | Arranque, eventos de Discord, restauración y apagado |
| [[config]] | Validación de entorno, `settings`, candado de instancia |
| [[lib - player]] | Estado por servidor: cola, voz, reproducción, autoplay, sesiones DJ, persistencia |
| [[lib - ytdlp]] | Todo lo que toca yt-dlp/FFmpeg: resolver, abrir stream, seek, volumen |
| [[lib - store]] | Persistencia JSON atómica con debounce |
| [[lib - library]] | Playlists y favoritos por usuario |
| [[lib - djmode]] | Curación de la sesión DJ: qué entra en el bloque siguiente (puro, sin red) |
| [[lib - transition]] | Mezclador PCM y decisiones de los cruces de DJ (solo modo DJ) |
| [[lib - bpm]] | Detección de BPM (FFT + autocorrelación) y caché por URL |
| [[lib - filters]] | DSP puro de las transiciones: atempo, envolventes, biquads, eco |
| [[lib - dj]] | Rol de DJ: decide quién puede usar comandos fuertes |
| [[lib - ui]] | Panel de control (embed + botones) |
| [[lib - commands]] | Carga dinámica de `commands/` |
| [[events - interactionCreate]] | Enrutado de componentes, comandos y autocompletado |
| [[lib - format]] / [[lib - logger]] | Utilidades |
| [[deploy-commands]] | Registro de slash commands |

## Reglas de dependencia (importantes)
1. **`lib/player.js` no importa `lib/ui.js`.** Evita una dependencia circular: el player avisa mediante un callback (`setQueueUpdateHandler`) que `index.js` conecta con `scheduleRender`. Ver [[Panel de control]].
2. **Todo acceso a yt-dlp/FFmpeg pasa por `lib/ytdlp.js`.** Los comandos nunca lanzan procesos.
3. **Todo acceso a disco pasa por `lib/store.js`.** Nadie más escribe en `.data/`.
4. **Los comandos son declarativos**: exportan `category` + `data` + `execute` (y opcionalmente `autocomplete`, `requiresQueue`, `djOnly`, `allowOutsideVoice`, `handleButton`/`handleSelect`). Ver [[lib - commands]].

## Dónde empezar a leer el código
1. [[index]] → cómo arranca todo.
2. [[events - interactionCreate]] → cómo llega un comando.
3. [[Flujo de reproducción]] → qué pasa en `/play`.
4. [[lib - player]] → el corazón.
