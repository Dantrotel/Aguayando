---
tags: [adr, fiabilidad]
status: aceptada
date: 2026-10-06
updated: 2026-10-07
---

# ADR-003 · Reintentos ante el 403 intermitente de YouTube

**Estado:** aceptada

## Contexto
Tras arreglar el audio, algunas peticiones fallaban con `unable to download video data: HTTP Error 403: Forbidden`: yt-dlp no entregaba ningún byte. Medido sobre el mismo vídeo: **~10–15 %** de las descargas (3/25, 1/10, 2/12 en distintas tandas). Probar otros clientes de reproducción (`android`, `web_safari`, `tv`, `ios`) **empeoró** el resultado (0 % de éxito con el vídeo de prueba). El 403 afecta a la URL firmada del formato elegido y es transitorio.

## Decisión
`openStream(url, attempts = 3)` reintenta la extracción completa si no llegan bytes en 15 s (o el stream termina vacío). **Cada intento hace una extracción nueva**, con una URL firmada distinta. Medido: con hasta 3 intentos, **0 fallos en 25** pruebas (algunas necesitaron 2–3 intentos).

Además:
- Una pista que falla tras los 3 intentos **se salta** (`handleTrackFailure`), no se reintenta en bucle.
- Tras **3 fallos consecutivos** se detiene la cola (evita un bucle con una cola de pistas rotas). `failStreak` se reinicia al reproducir con éxito.
- La precarga usa 2 intentos.
- `getTitle` ya no existe: `resolve` devuelve `null` si falla en vez de abortar el comando.

## Consecuencias
- Fiabilidad práctica alta con un coste de **latencia** (hasta ~6 s en el peor caso antes de saltar).
- Si YouTube bloquea la IP de forma sostenida, los reintentos no bastan → cookies/proxy ([[Variables de entorno]]).

## Alternativas descartadas
- Cambiar de cliente de reproducción: peor en las pruebas.
- Reintentar solo la descarga con la misma URL: la URL firmada es la que da 403.

Relacionado: [[ADR-001 yt-dlp como backend]] · [[lib - ytdlp]] · [[Solución de problemas]]
