---
tags: [operaciones, desarrollo]
updated: 2026-10-07
---

# Guía de desarrollo

## Scripts
| Comando | Qué hace |
|---|---|
| `npm start` | Arranca el bot |
| `npm run deploy` | Registra los slash commands ([[deploy-commands]]) |
| `npm test` | Tests (`node --test`, sin red) |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run format` | Prettier (escribe) |
| `node --check <archivo>` | Comprobación rápida de sintaxis |

## Checklist antes de dar algo por terminado
```bash
npm test && npm run lint && npx prettier --check "**/*.js"
```
Y si tocaste comandos: `npm run deploy`. Si cambiaste comportamiento: actualiza `MEMORY.md` y la nota afín de este vault ([[Cómo mantener este vault]]).

## Estilo
- **CommonJS** (`require`), sin build ni TypeScript.
- Prettier: comillas simples, ancho 120, comas finales, paréntesis en arrow functions.
- ESLint: `no-unused-vars` (aviso; ignora args que empiezan por `_`), `no-undef`, `eqeqeq`, `prefer-const`.
- Comentarios y mensajes de usuario **en español**.

## Cómo añadir un comando
1. Crea `commands/<nombre>.js` con `data` y `execute` (+ `autocomplete` / `requiresQueue` si procede) → contrato en [[lib - commands]].
2. Usa `MessageFlags.Ephemeral` (no `ephemeral: true`, está deprecado) para respuestas privadas.
3. Si cambia la cola: invalida el prefetch y persiste (ya lo hacen las funciones de [[lib - player]]; úsalas, no toques `queue.songs` directamente).
4. `npm run deploy`, reinicia el bot.
5. Documenta en [[Referencia de comandos]].

## Tests: cómo están aislados
Cada archivo de test corre en su propio proceso, así que fija el entorno **antes** de los `require`:
```js
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-xxx-'));
process.env.DATA_DIR = TMP;      // nada toca .data/ real
process.env.PREFETCH = 'false';  // no lanzar yt-dlp
process.env.AUTO_RESUME = 'false';
process.env.TRANSITIONS = 'false'; // opcional: sin cruces (test/djmode.test.js lo usa)
```
Limpieza en `test.after` (`fs.rmSync(TMP, …)`) y `player.destroyAll()` en `beforeEach`.

### Técnicas útiles
- **Simular módulos sin red**: `lib/player.js` llama a `ytdlp.openStream(...)` por propiedad del objeto, así que un test puede sustituirla (`ytdlp.openStream = async () => …`) y restaurarla en `finally`.
- **Player falso**: asignar `queue.player = { state: { status, playbackDuration }, stop() {} }` permite probar decisiones que dependen del estado sin audio.
- **Evento de fin de pista**: `queue.player.emit('idle')` dispara `onTrackEnd`.
- **Limpieza de temporizadores**: tras forzar `idle`, llamar a `destroyAll({ persist: false })`; si no, el temporizador de inactividad (30 s) mantiene vivo el proceso de test.
- Para leer lo persistido: `store.flush('queues')` y luego `store.readJson(...)` (el guardado normal es diferido).
- **Probar los cruces** (`test/transition.test.js`): además de doblar `openStream`/`pcmFromOpened`, hay que **sembrar el BPM** (`bpm.seed(url, bpm)`), **sustituir `bpm.ensure`** por un no-op (si no, lanza yt-dlp de verdad) y dar al player **`channel` y un `connection` falso con `joinConfig`** (para no llamar a `joinVoiceChannel` y satisfacer `persistGuild`). La salida del mezclador se consume con un **bucle de `read()` en `setInterval`** como hace el AudioPlayer: un `createAudioResource` adjunta `once('readable')` y los eventos `data` dejan de fluir.

## Qué NO cubren los tests
La reproducción con **voz real** de Discord (conexión, audio, panel, botones, autocompletado en cliente). Se verifica a mano → ver «Verificado en vivo» en `MEMORY.md` y [[Deuda técnica]].

## Reglas del código que conviene recordar
Resumen en [[lib - player]] (sección «Reglas que no se deben romper»). Las más importantes: apagar con `saveAndDestroyAll`, invalidar prefetch + persistir en cada cambio de cola, `persistGuild` fusiona.

Ver: [[Calidad y CI]] · [[Mapa de módulos]]
