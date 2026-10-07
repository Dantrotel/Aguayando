---
tags: [operaciones, despliegue]
updated: 2026-10-07
---

# Ejecución y despliegue

## Hoy: en el PC (Windows)
```bash
npm start      # primer plano; Ctrl+C para detener
```
- **Detén siempre con Ctrl+C.** `Stop-Process`, `taskkill /F` o cerrar la ventana a la fuerza **no** ejecutan el apagado ordenado: no se vuelca el estado pendiente (se pierde, como mucho, lo de los últimos segundos; la posición se guarda cada 10 s) y queda un `.bot.lock` obsoleto, que se reemplaza solo al siguiente arranque. → [[ADR-009 Apagado que guarda antes de destruir]], [[ADR-007 Candado de instancia única]].
- **Una sola instancia**: si abres otra con el mismo token, la segunda se niega a arrancar.
- Comprueba procesos de Node colgados antes de arrancar:
  ```powershell
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select ProcessId, CommandLine
  ```

## Mantenimiento periódico
| Tarea | Con qué frecuencia | Cómo |
|---|---|---|
| Actualizar **yt-dlp** | Cuando `/play` falle o cada pocas semanas | `yt-dlp -U` (o `winget upgrade yt-dlp.yt-dlp`) |
| Actualizar dependencias | De vez en cuando | `npm outdated`, `npm update`; mantener `@discordjs/voice` ≥ 0.19 |
| Copia de `.data/` | Antes de cambios grandes | Copiar la carpeta |
| Registrar comandos | Al cambiar comandos | `npm run deploy` |

YouTube cambia a menudo; casi todos los fallos de reproducción se arreglan actualizando yt-dlp → [[Solución de problemas]].

## Logs
Salida estándar con marca de tiempo y nivel ([[lib - logger]]). `DEBUG=true` añade detalle. No hay rotación ni archivo de log; si lo lanzas como servicio, redirige la salida.

## Mañana: en un servidor (Fases E del [[Roadmap]], no implementado)
Plan acordado: primero seguir ampliando funciones y **dejar Docker para el final**.
- **Docker**: imagen `node:22-slim` + `yt-dlp` + `ffmpeg`, usuario no root, volumen para `.data/` y para las cookies, `restart: unless-stopped`.
- **Alternativa sin Docker**: PM2 (`ecosystem.config.js`) o `systemd`.
- Requisitos a tener en cuenta:
  - Node ≥ 22.12, yt-dlp y FFmpeg en el `PATH` de la imagen.
  - `DATA_DIR` en un volumen persistente.
  - **Una instancia** por token; no escalar horizontalmente.
  - En IPs de servidor YouTube suele pedir cookies o un proxy → `YTDLP_COOKIES` / `YTDLP_PROXY` ([[Variables de entorno]]).
  - Enviar `SIGTERM` para parar (el bot lo maneja y guarda el estado).

Ver: [[Puesta en marcha]] · [[Calidad y CI]]
