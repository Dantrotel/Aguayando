---
tags: [operaciones, troubleshooting]
aliases: [Troubleshooting, FAQ]
updated: 2026-10-07
---

# Solución de problemas

Cada entrada: **síntoma → causa → solución**. Los primeros casos son incidencias reales que se resolvieron durante el desarrollo.

## Audio
### El bot entra al canal pero **no suena nada**
- **Causa**: falta soporte **DAVE** (cifrado E2EE de voz, obligatorio desde marzo 2026). Con `@discordjs/voice` 0.18 el bot se conecta pero no puede enviar audio, sin ningún error visible.
- **Solución**: `@discordjs/voice` ≥ 0.19 (Node ≥ 22.12). Comprueba con `generateDependencyReport()` que aparece `DAVE Libraries`. → [[ADR-008 DAVE y voice 0.19]]

### `ERROR: unable to write data: [Errno 32] Broken pipe` (de yt-dlp)
- **Causa**: FFmpeg moría al arrancar con `Invalid data found when processing input`: `@discordjs/voice` lo lanza con `-analyzeduration 0` y a veces decide el formato sin bytes suficientes. FFmpeg cierra su entrada y yt-dlp recibe el `Broken pipe`.
- **Solución** (ya aplicada): no usar `StreamType.Arbitrary`; detectar el formato por magic bytes y reproducir Opus directo; si hay que transcodificar, FFmpeg propio **sin** `-analyzeduration 0`. → [[ADR-002 Opus directo sin FFmpeg]]

### `yt-dlp no devolvió audio (intento n/3)` o `HTTP Error 403: Forbidden`
- **Causa**: YouTube rechaza de forma intermitente (~10 %) la descarga de la URL firmada.
- **Solución**: ya reintenta 3 veces con extracción nueva. Si es constante: actualizar yt-dlp (`yt-dlp -U`); en servidores usar cookies o proxy. → [[ADR-003 Reintentos ante 403]]

### «Sign in to confirm you're not a bot»
- **Causa**: YouTube bloquea la IP (habitual en VPS/datacenter).
- **Solución**: `YTDLP_COOKIES` (cookies exportadas del navegador) y/o `YTDLP_PROXY`. → [[Variables de entorno]]

### Al cambiar el volumen se corta el sonido un momento
Es lo esperado: el volumen se aplica en FFmpeg y hay que reabrir la pista en la misma posición → [[Comandos de audio]].

## Arranque y operación
### `DiscordAPIError[10062]: Unknown interaction`
- **Causa**: **dos instancias** del bot con el mismo token; ambas reciben la interacción y la segunda llega tarde.
- **Solución**: cierra la sobrante. El candado `.bot.lock` lo evita. → [[ADR-007 Candado de instancia única]]

### `Ya hay otra instancia del bot corriendo (PID n)`
Hay otro proceso vivo. Ciérralo (`Get-CimInstance Win32_Process -Filter "Name='node.exe'"`). Si el PID no existe, el candado es obsoleto y se reemplaza solo.

### `Faltan variables de entorno: DISCORD_TOKEN, CLIENT_ID`
Falta o está mal el `.env` (debe estar en la raíz del proyecto). → [[Puesta en marcha]]

### No encuentra `yt-dlp` o `ffmpeg`
Aviso de `validateBinaries`. Instálalos y **reabre la terminal** para refrescar el `PATH`. Comprueba con `yt-dlp --version` y `ffmpeg -version`.

### Los comandos no aparecen o están desactualizados en Discord
`npm run deploy` (registra todo lo de `commands/`). Los autocompletados y opciones nuevas también requieren el deploy. → [[deploy-commands]]

### Error de motor: `The engine "node" is incompatible`
Node < 22.12. Actualiza Node. → [[Stack y dependencias]]

## Datos y reanudación
### Tras reiniciar, la música no se reanuda sola
Se reanuda solo si: `AUTO_RESUME` no es `false`, la cola tiene menos de `RESUME_MAX_AGE_H` horas, el canal de voz existe y **hay al menos un humano**, y el cierre anterior fue ordenado (Ctrl+C). Si el canal estaba vacío, la cola se restaura **sin sonar** y queda inerte hasta `/stop` ([[Deuda técnica]]). → [[Persistencia y reanudación]]

### Quiero empezar de cero
Para el bot y borra la carpeta `.data/`. → [[Archivos de datos]]

### `⚠️ No se pudo leer xxx.json`
Un archivo de `.data/` está corrupto; se usa el valor por defecto. Se sobrescribirá al guardar: restaura una copia si la tienes.

## Interfaz
### Los botones de `/queue` o el selector de `/play` no responden
Los manejadores (`handleButton`/`handleSelect`) se cargan con los comandos: si acabas de tocar código, **reinicia** el bot. Si el selector contesta «⏳ El selector caducó», vuelve a pedir `/play` (caduca a los 5 min). → [[ADR-010 Componentes por prefijo]]

### El panel no aparece o no se actualiza
Se dibuja en el canal donde se usó el primer comando, tras un comando o evento. Si borraste el mensaje se recrea en el siguiente refresco. → [[Panel de control]]

### Aviso `Supplying "ephemeral" … is deprecated`
Usar `flags: MessageFlags.Ephemeral` (ya corregido en todo el código).

Ver: [[Ejecución y despliegue]] · [[Deuda técnica]]
