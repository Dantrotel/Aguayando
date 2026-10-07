---
tags: [adr, autoplay]
status: aceptada
date: 2026-10-07
---

# ADR-006 · Autoplay («radio infinita») opt-in

**Estado:** aceptada

## Contexto
Se quiere que el bot no se quede en silencio al acabar la cola. Pero a mucha gente le molesta que un bot siga «solo» con música que nadie pidió, y consume datos y recursos.

## Decisión
- Función **desactivada por defecto**, activable por servidor con `/autoplay on` (o `/settings autoplay`) y **persistida** en `guilds.json`.
- Fuente de relacionadas **sin dependencias nuevas**: la mix de YouTube (`watch?v=<id>&list=RD<id>`) con `yt-dlp --flat-playlist`.
- Al quedar la cola vacía, se encolan **hasta 5** relacionadas, filtrando lo ya reproducido (historial), lo que ya esté en cola y la propia semilla.
- **No se dispara tras un salto manual** (`/skip`, botón): si el usuario salta, no quiere más.
- `autoSeed` evita reencolar siempre desde el mismo origen; las canciones automáticas llevan `requestedBy = null`.

## Consecuencias
- Respetuoso por defecto; quien lo quiere lo activa y se recuerda entre reinicios.
- La calidad de las relacionadas depende de la mix de YouTube (puede derivar de género).
- Verificado: `resolveRelated` con una URL real (10 relacionadas) y la lógica con un mock. **No** probado todavía con voz real.

## Alternativas descartadas
- Activo por defecto con `/autoplay off`: menos respetuoso.
- API externa de recomendaciones (Spotify/Last.fm): dependencia y claves nuevas, innecesario.

Relacionado: [[Comandos de audio]] · [[lib - player]] · [[Deuda técnica]]
