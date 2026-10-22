---
tags: [proyecto, glosario]
updated: 2026-10-22
---

# Glosario

| Término | Significado |
|---|---|
| **ADR** | *Architecture Decision Record*: nota breve que explica una decisión y su porqué → [[Plantilla ADR]] |
| **Autoplay / radio infinita** | Encolar canciones relacionadas al terminar la cola → [[ADR-006 Autoplay opt-in]] |
| **`atempo`** | Filtro de FFmpeg que cambia el tempo; solo acepta 0.5–2 por instancia, así que se encadena → [[lib - filters]] |
| **BPM** | *Beats per minute*: tempo de una canción. Aquí se detecta con FFT + autocorrelación y se normaliza al registro `[90, 180)` → [[lib - bpm]] |
| **`autoSeed`** | URL de la última canción que originó un autoplay; evita repetir el mismo origen |
| **Cooldown** | Tiempo mínimo entre dos usos de `/play` por el mismo usuario |
| **Cruce (transición)** | Solape entre la pista saliente y la entrante al final de una canción (solo modo DJ); con la entrante **emparejada en BPM** → [[ADR-014 Transiciones cruzadas con emparejamiento de BPM]] |
| **`current`** | Pista que suena o se está cargando; **no** está en `songs` → [[ADR-005 Cola con current y songs]] |
| **DAVE** | Protocolo de cifrado extremo a extremo de voz de Discord; obligatorio desde marzo 2026 → [[ADR-008 DAVE y voice 0.19]] |
| **Debounce** | Agrupar varios cambios en una sola escritura diferida (1 s en [[lib - store]]) |
| **DJ (rol)** | Rol de administración con `/settings dj`: restringe los comandos fuertes con 2+ oyentes → [[lib - dj]]. No confundir con el **modo DJ** |
| **`djFill`** | Rellena la cola con un bloque del **modo DJ**; anti-solape `djFillInFlight` → [[lib - player]] |
| **`djPicked`** | urls ya pinchadas por la sesión DJ (máx. 50), para no repetir |
| **EBML** | Formato base de los contenedores Matroska/WebM; sus primeros bytes son `1A 45 DF A3` |
| **Efímero** | Respuesta visible solo para quien ejecutó el comando |
| **`failStreak`** | Contador de pistas **consecutivas** que fallaron al abrirse (tope 3) |
| **FFmpeg** | Herramienta de audio externa; aquí solo para volumen, seek y formatos no-Opus |
| **Flat playlist** | Modo de yt-dlp que lista una playlist sin resolver cada vídeo |
| **Intents** | Permisos de eventos que el bot solicita a Discord (`Guilds`, `GuildVoiceStates`) |
| **Lock (`.bot.lock`)** | Archivo con el PID que impide dos instancias → [[ADR-007 Candado de instancia única]] |
| **Magic bytes** | Primeros bytes de un archivo que identifican su formato → [[Flujo de reproducción]] |
| **Mezclador (`PcmMix`)** | Motor de los cruces: recibe el PCM de dos pistas a la vez y emite una sola salida; la saliente nunca se interrumpe → [[lib - transition]] |
| **Mix de YouTube** | Lista automática `list=RD<id>` de vídeos relacionados con uno dado |
| **Modo DJ (`/djmode`)** | Sesión infinita personalizada por bloques desde la biblioteca + relacionadas; sin locución y con prioridad sobre el autoplay → [[ADR-013 Modo DJ sin locución]] |
| **MOC** | *Map of Content*: nota índice ([[00 - Inicio]]) |
| **Ogg / WebM** | Contenedores de audio; YouTube entrega Opus en WebM |
| **Opus** | Códec de audio que Discord usa en voz |
| **PCM (`s16le`)** | Audio sin comprimir; lo que produce FFmpeg cuando hay que transcodificar |
| **Prefetch** | Abrir la siguiente pista mientras suena la actual → [[lib - player]] |
| **`positionBaseMs`** | Desde qué punto empezó el stream actual (seek); se suma a `playbackDuration` |
| **`queue`** | Estado de un servidor en memoria → [[Estado de la cola]] |
| **`restart`** | Marca `{ seekMs }` que hace que `onTrackEnd` reabra la **misma** pista (cambio de volumen, `/skipto 1`) |
| **Seek** | Empezar el audio desde un punto (`-ss` de FFmpeg) |
| **Seed (semilla)** | Canción de la que se piden relacionadas |
| **`skipFlag`** | Indica salto manual: evita repetir en `loop track` y no activa el autoplay |
| **Slash command** | Comando `/algo` registrado en Discord → [[Referencia de comandos]] |
| **`songs`** | Pistas en espera |
| **Vault** | Esta carpeta de notas, abierta con Obsidian |
| **yt-dlp** | Binario que extrae audio y metadatos de YouTube → [[ADR-001 yt-dlp como backend]] |

Volver a [[00 - Inicio]].
