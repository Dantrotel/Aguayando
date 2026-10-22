---
tags: [decision, djmode, curación]
status: aceptada
date: 2026-10-21
---

# ADR-013 · Modo DJ («sesión infinita personalizada») sin locución

**Estado:** aceptada (a petición del usuario). Añade el comando `/djmode` (22.º del bot).

## Contexto
El usuario quiso «una función parecida a la de DJ de Spotify». De esa función hay tres piezas posibles: (a) **sesión infinita personalizada** que curatea según tu gusto, (b) **locución** del DJ por voz (TTS) o comentarios en el chat, y (c) botones de control.

Respuestas del usuario (2026-10-21):
- Quiere **la sesión infinita personalizada**.
- Música desde **biblioteca del bot + YouTube** (no hay API de Spotify; eso ya está en la Fase F del [[Roadmap]]).
- **«No quiero locución»** → ni TTS ni comentarios de presentación.
- Nombre del comando: **`/djmode`** (el bot ya usa «DJ» para el rol de administración, [[ADR-011 Rol DJ y voto-skip]]).

## Decisión
- **`/djmode estado:on|off`** (categoría Audio, exige canal de voz como casi todos). No es `djOnly`: la lista del rol DJ sigue siendo `stop`, `skip`, `volume`, `clear`, `loop`.
- Al activar se recuerda **quién** lo activó (`queue.djUserId`): su biblioteca (favoritos + playlists) alimenta la sesión; el historial del servidor aporta semillas. Cualquiera puede seguir encolando a mano.
- **Curación por bloques** en [[lib - djmode]]: 6 pistas por bloque = favoritos + playlists + relacionadas de yt-dlp (`resolveRelated` sobre la canción actual o el historial), sin repetir lo de la cola, el historial reciente ni lo ya pinchado en la sesión.
- **Relleno proactivo**: `onTrackEnd` pide el bloque cuando quedan **≤ 2** canciones en espera (no se espera a vaciarse) → sin huecos entre bloques.
- **Precedencia sobre el autoplay**: con `queue.djMode` activo no se dispara `autoQueueRelated`; el modo DJ manda (decisión 3 del plan). `/djmode off` devuelve el control al autoplay.
- **Persistencia**: `djMode` + `djUserId` en `guilds.json` (vía `persistGuild`, como el autoplay) y `djMode`/`djUserId`/`djPicked` en `queues.json` (la sesión sobrevive reinicios).

## Consecuencias
**Positivas**
- Sesión que nunca se acaba y mezcla lo conocido con descubrimiento, sin configuración.
- Cero dependencias nuevas y cero cambios en el audio: la «voz del DJ» queda fuera por elección del usuario.

**Negativas / a recordar**
- Sin locución ni mensajes al cambiar de bloque: si más adelante se quiere, habrá que decidir embeds o TTS (nueva dependencia + tocar el player).
- La biblioteca es **por usuario**: si activa el modo alguien sin favoritos ni playlists, la sesión se apoya solo en relacionadas (el comando lo avisa).
- Pendiente de prueba en vivo (solo tests con mocks, sin red ni voz real).

## Alternativas descartadas
- **Locución con TTS** (`msedge-tts`, `google-tts-api`): descartada explícitamente por el usuario («no quiero locución»).
- **Comentarios del DJ en el chat**: no se pidieron; se puede añadir después sin tocar la curación.
- **Comando `/dj`**: choca con la terminología del rol DJ (`djRoleId`, `djOnly`).
- **Solo biblioteca local o con API de Spotify**: la primera es pobre sin semillas; la segunda exige credenciales y está aplazada a la Fase F.

## Relacionado
`[[ADR-006 Autoplay opt-in]]` · `[[lib - djmode]]` · `[[lib - player]]` · `[[Comandos de audio]]` · `[[Referencia de comandos]]`
