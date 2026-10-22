const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aislamiento: datos en temporal, sin prefetch/reanudación (lanzarían yt-dlp).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-trans-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';
process.env.TRANSITIONS = 'true';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const transition = require('../lib/transition');
const djmode = require('../lib/djmode');
const player = require('../lib/player');
const ytdlp = require('../lib/ytdlp');
const bpm = require('../lib/bpm');
const { settings } = require('../config');

// Nunca analizar de verdad aquí (spawn de yt-dlp): los BPM se siembran a mano.
const origEnsure = bpm.ensure;
bpm.ensure = async () => null;

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond, timeoutMs = 5000, msg = 'condición') {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`timeout esperando: ${msg}`);
    await tick(15);
  }
}

// `n` frames estéreo s16le con valor constante (fácil de asertar).
function constFrames(n, v) {
  const buf = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(v, i * 4);
    buf.writeInt16LE(v, i * 4 + 2);
  }
  return buf;
}

// Consume la salida del mezclador como lo haría el AudioPlayer (bucle de
// read() en vez de eventos 'data', que entrían en conflicto con el
// `once('readable')` que adjunta createAudioResource). Devuelve las muestras
// (L == R) y expone `stop()`; el timer está unref para no alargar el proceso.
function drain(mix) {
  const seen = [];
  const iv = setInterval(() => {
    for (;;) {
      const chunk = mix.out.read();
      if (!chunk) break;
      for (let i = 0; i + 3 < chunk.length; i += 4) seen.push(chunk.readInt16LE(i));
    }
  }, 5);
  iv.unref();
  seen.stop = () => clearInterval(iv);
  return seen;
}

// --- Decisiones puras ---

test('plan calcula apertura y cruce a partir de la duración y el seek', () => {
  const p = transition.plan({ durationMs: 200000, fadeMs: 6000, leadMs: 3000, seekMs: 50000 });
  assert.equal(p.ok, true);
  assert.equal(p.spawnInMs, 141000, 'abre 6 s antes del final y 3 s de antelación');
  assert.equal(p.fadeInMs, 144000);
  assert.equal(p.fadeFrames, 288000, '6 s a 48 kHz');
});

test('plan rechaza pistas sin duración o demasiado cortas', () => {
  assert.equal(transition.plan({ durationMs: 0 }).ok, false);
  assert.equal(transition.plan({ durationMs: 8000, fadeMs: 6000, leadMs: 3000 }).ok, false);
  assert.equal(transition.plan({ durationMs: 20000, fadeMs: 6000, leadMs: 3000, seekMs: 19500 }).ok, false);
});

test('shouldOpen exige modo DJ, sin repetición y una siguiente con duración', () => {
  const base = { djMode: true, hasMixer: true, current: { url: 'a' }, next: { url: 'b', duration: 60 } };
  assert.equal(transition.shouldOpen(base).ok, true);
  assert.equal(transition.shouldOpen({ ...base, djMode: false }).ok, false);
  assert.equal(transition.shouldOpen({ ...base, loop: 'track' }).ok, false);
  assert.equal(transition.shouldOpen({ ...base, skipFlag: true }).ok, false);
  assert.equal(transition.shouldOpen({ ...base, restart: { seekMs: 0 } }).ok, false);
  assert.equal(transition.shouldOpen({ ...base, hasMixer: false }).ok, false);
  assert.equal(transition.shouldOpen({ ...base, next: null }).ok, false);
  assert.equal(transition.shouldOpen({ ...base, next: { url: 'b' } }).ok, false, 'sin duración no hay cuándo cruzar');
});

test('tempoPlan empat BPM: ratio = saliente/entrante con tope', () => {
  assert.deepEqual(transition.tempoPlan(128, 128), { ok: true, ratio: 1, filter: null, reason: null });
  const up = transition.tempoPlan(128, 96); // 1.333… → tope 1.33
  assert.equal(up.ok, true);
  assert.equal(up.ratio, 1.33);
  assert.equal(up.filter, 'atempo=1.33');
  const down = transition.tempoPlan(96, 128); // 0.75 → justo el mínimo
  assert.equal(down.ratio, 0.75);
  assert.equal(down.filter, 'atempo=0.75');
  assert.equal(transition.tempoPlan(null, 120).ok, false, 'sin BPM no hay cruce');
  assert.equal(transition.tempoPlan(120, null).ok, false);
});

test('isEnoughAudio exige cola tras el cruce (contando el atempo)', () => {
  assert.equal(transition.isEnoughAudio(60000, 1, 6000), true);
  assert.equal(transition.isEnoughAudio(9000, 1, 6000), false, 'menos de 5 s tras el cruce');
  assert.equal(transition.isEnoughAudio(8000, 2, 6000), false, 'a 2x dura 4 s: no llega');
  assert.equal(transition.isEnoughAudio(30000, 2, 6000), true);
});

test('styleFor rota por pista en auto o devuelve el fijo', () => {
  assert.equal(djmode.styleFor(0), 'bass');
  assert.equal(djmode.styleFor(1), 'crossfade');
  assert.equal(djmode.styleFor(2), 'echo');
  assert.equal(djmode.styleFor(3), 'bass');
  assert.equal(djmode.styleFor(99, 'echo'), 'echo', 'modo fijo manda');
});

// --- Mezclador (PcmMix) ---

test('sin cruce, la saliente pasa en transparente bit a bit', async () => {
  const mix = new transition.PcmMix();
  const seen = drain(mix);
  const a = new PassThrough();
  mix.addSource(a, { procs: [], song: { title: 'A' } });
  a.write(constFrames(200, 7777));
  a.end();
  await waitFor(() => mix.out.writableEnded, 1000, 'sin fuentes la salida termina');
  assert.equal(seen.length, 200);
  for (const s of seen) assert.equal(s, 7777);
});

test('el cruce solapa saliente y entrante con potencia igual', async () => {
  const mix = new transition.PcmMix();
  const seen = drain(mix);
  const events = [];
  mix.on('mixdone', (e) => events.push(e));
  let killed = 0;

  const a = new PassThrough();
  const b = new PassThrough();
  mix.addSource(a, { procs: [{ kill: () => killed++ }], song: { title: 'A' } });
  a.write(constFrames(50, 10000)); // 50 frames de A en transparente
  await tick(30);
  assert.equal(mix.framesOut, 50, 'la saliente pasa tal cual antes del cruce');
  assert.equal(seen[49], 10000);

  mix.addSource(b, { procs: [], song: { title: 'B' } });
  b.write(constFrames(300, 8000));
  await tick(30);
  assert.equal(mix.framesOut, 50, 'la entrante solo espera en búfer (sin consumirse)');

  assert.equal(mix.beginMix({ fadeFrames: 100, effect: 'crossfade' }), true);
  a.write(constFrames(300, 10000));
  await tick(30);

  // Misma pista de tiempo: el índice 50 es el inicio del cruce.
  assert.equal(seen[50], 10000, 'p=0: manda la saliente');
  const mid = seen[100]; // p=0.5
  assert.ok(Math.abs(mid - 12728) <= 2, `p=0.5 suma ambas a potencia igual (salió ${mid})`);
  assert.ok(Math.abs(seen[149] - 8156) <= 2, 'p=0.99: casi toda la entrante');
  assert.equal(seen[150], 8000, 'fin del cruce: solo la entrante');
  assert.equal(events.length, 1, 'mixdone se emite una sola vez');
  assert.equal(events[0].incoming.song.title, 'B');
  assert.equal(killed, 1, 'los procesos de la saliente mueren al cerrar el cruce');
  assert.equal(mix.sources.length, 1, 'la entrante sigue viva tras el cruce');
  assert.equal(mix.sources[0].song.title, 'B');

  // Al agotarse la entrante, la salida termina (el player verá "idle").
  b.write(constFrames(50, 8000));
  b.end();
  await waitFor(() => mix.out.writableEnded, 1000, 'la salida termina sin fuentes');
  assert.equal(seen.length, 400);
});

test('si la entrante muere a mitad del cruce se aborta y el saliente recupera el nivel', async () => {
  const mix = new transition.PcmMix();
  const seen = drain(mix);
  const done = [];
  const gone = [];
  mix.on('mixdone', (e) => done.push(e));
  mix.on('sourcegone', (e) => gone.push(e));

  const a = new PassThrough();
  const b = new PassThrough();
  mix.addSource(a, { procs: [], song: { title: 'A' } });
  mix.addSource(b, { procs: [], song: { title: 'B' } });

  a.write(constFrames(1000, 10000)); // 1000 frames antes del cruce
  await tick(20);
  b.write(constFrames(24000, 8000)); // entrante: solo media vuelta de cruce en búfer
  await tick(20);
  assert.equal(mix.beginMix({ fadeFrames: 48000, effect: 'crossfade' }), true); // cruce de 1 s
  a.write(constFrames(12000, 10000));
  await tick(30);
  assert.ok(seen[10000] > 10000 && seen[10000] < 14142, 'mezclando ambas antes de la avería');

  // La entrante se corta en seco: su búfer se agota a mitad del cruce.
  b.end();
  a.write(constFrames(40000, 10000));
  await tick(60);

  assert.ok(
    gone.some((e) => e.source.song.title === 'B'),
    'sourcegone de la entrante',
  );
  assert.equal(done.length, 0, 'un cruce abortado no se da por completado');
  assert.ok(Math.abs(seen[30000] - 10000) <= 2, '80 ms tras la avería el saliente está a nivel completo');
  assert.ok(Math.abs(seen[52000] - 10000) <= 2, 'y sigue sonando al cerrar el cruce');
  assert.equal(mix.sources.length, 1, 'la saliente no se retira con el cruce abortado');
  assert.equal(mix.sources[0].song.title, 'A');
});

test('destroy cierra la salida y mata los procesos de todas las fuentes', async () => {
  const mix = new transition.PcmMix();
  let killed = 0;
  const a = new PassThrough();
  mix.addSource(a, { procs: [{ kill: () => killed++ }], song: { title: 'A' } });
  await tick(10);
  mix.destroy();
  assert.equal(killed, 1);
  assert.equal(mix.sources.length, 0);
  await waitFor(() => mix.out.writableEnded, 1000, 'destroy termina la salida');
  mix.destroy(); // idempotente
});

// --- Integración con el reproductor ---

// Doble de yt-dlp/FFmpeg: streams PCM sintéticos y registro de llamadas.
function stubPlayback() {
  const orig = {
    openStream: ytdlp.openStream,
    pcmFromOpened: ytdlp.pcmFromOpened,
    resourceFromOpened: ytdlp.resourceFromOpened,
    resolveRelated: ytdlp.resolveRelated,
  };
  const calls = { opens: 0, pcm: [], procs: [] };
  ytdlp.openStream = async () => {
    calls.opens++;
    return { proc: { kill() {} }, stream: null, type: null };
  };
  ytdlp.pcmFromOpened = (_opened, opts = {}) => {
    const proc = {
      killed: 0,
      kill() {
        this.killed++;
      },
    };
    const stream = new PassThrough();
    calls.pcm.push({ opts, stream });
    calls.procs.push(proc);
    return { proc, stream, procs: [proc] };
  };
  ytdlp.resourceFromOpened = () => ({ resource: { fake: true }, procs: [] });
  ytdlp.resolveRelated = async () => []; // djFill sin red
  return {
    calls,
    restore() {
      ytdlp.openStream = orig.openStream;
      ytdlp.pcmFromOpened = orig.pcmFromOpened;
      ytdlp.resourceFromOpened = orig.resourceFromOpened;
      ytdlp.resolveRelated = orig.resolveRelated;
    },
  };
}

// Player falso: sin audio real, pero conserva el estado del reproductor.
function fakePlayer() {
  const p = new EventEmitter();
  p.state = { status: 'idle', playbackDuration: 0 };
  p.play = () => {};
  p.stop = () => {};
  return p;
}

const S = (title, seconds) => ({ title, url: `https://youtu.be/${title}`, duration: seconds });

// Ajustes cortos para que los timers del test disparen en milisegundos.
async function withShortTransitions(fn) {
  const fade = settings.transitionFadeMs;
  const lead = settings.transitionLeadMs;
  settings.transitionFadeMs = 1000; // mínimo permitido
  settings.transitionLeadMs = 500;
  try {
    await fn();
  } finally {
    settings.transitionFadeMs = fade;
    settings.transitionLeadMs = lead;
  }
}

beforeEach(() => {
  player.destroyAll({ persist: false });
});

test('modo DJ con transiciones: cruce completo con el BPM de la entrante empatado', async () => {
  const stub = stubPlayback();
  try {
    await withShortTransitions(async () => {
      const guildId = 'gTrans';
      const songA = S('A', 3.5); // 3500 ms → apertura a 1,5 s, cruce a 2,5 s
      const songB = S('B', 120);
      bpm.seed(songA.url, 128);
      bpm.seed(songB.url, 96);

      player.enqueue(guildId, songA);
      player.enqueue(guildId, songB);
      const q = player.queues.get(guildId);
      q.djMode = true;
      q.player = fakePlayer();
      q.channel = { id: 'vc-fake' };
      // Conexión simulada: evita joinVoiceChannel y satisface persistGuild.
      q.connection = { joinConfig: { channelId: 'vc-fake' }, destroy() {}, subscribe() {}, on() {} };

      player.ensurePlaying(guildId, { id: 'vc-fake' });
      await waitFor(() => q.mixer, 2000, 'el modo DJ con transiciones usa mezclador');
      drain(q.mixer); // consume la salida como lo haría Discord

      // 2,5 s de saliente (hasta el inicio del cruce) y entrante lista en búfer.
      stub.calls.pcm[0].stream.write(constFrames(120000, 10000));
      await waitFor(() => stub.calls.pcm.length >= 2, 4000, 'abre la entrante en la apertura');
      stub.calls.pcm[1].stream.write(constFrames(300000, 8000));
      assert.equal(stub.calls.pcm[1].opts.filter, 'atempo=1.33', 'la entrante se atempoa para empatar 96→128');
      assert.equal(stub.calls.pcm[0].opts.filter, undefined, 'la saliente suena con su tempo natural');

      await waitFor(() => q.mixer.mixing, 3000, 'el cruce arranca en el momento programado');
      assert.equal(q.mixer.incomingStartMs, 2500, 'la entrante entra justo a los 2,5 s (3,5 − 1 de cruce)');
      stub.calls.pcm[0].stream.write(constFrames(60000, 10000)); // cola de A durante el cruce

      await waitFor(() => q.current?.title === 'B', 3000, 'el cruce completa y B pasa a ser la actual');
      assert.ok(
        !q.transition || q.transition.songA.title === 'B',
        'el cruce viejo de A ya no existe (se rearma desde B)',
      );
      assert.equal(q.tempoRatio, 1.33, 'B sigue sonando con el tempo empatado');
      assert.ok(
        Math.abs(q.positionBaseMs + 2500) <= 2,
        `positionBase compensa el arranque de B (salió ${q.positionBaseMs})`,
      );
      assert.ok(!q.songs.some((s) => s.title === 'B'), 'B sale de la espera: ya está sonando');
      assert.ok(
        q.history.some((h) => h.title === 'B'),
        'B entra en el historial',
      );
      assert.ok(stub.calls.procs[0].killed >= 1, 'los procesos de la saliente mueren al cerrar el cruce');
      assert.ok(q.mixer, 'el mezclador sigue vivo reproduciendo a B');
      assert.equal(q.procs.includes(stub.calls.procs[0]), false, 'queue.procs queda solo con procesos vivos');
    });
  } finally {
    stub.restore();
    player.destroyAll({ persist: false });
  }
});

test('un /skip a mitad de cruce lo cancela y avanza limpio a la siguiente', async () => {
  const stub = stubPlayback();
  try {
    await withShortTransitions(async () => {
      const guildId = 'gTransSkip';
      const songA = S('SkA', 3.5);
      const songB = S('SkB', 120);
      bpm.seed(songA.url, 128);
      bpm.seed(songB.url, 96);

      player.enqueue(guildId, songA);
      player.enqueue(guildId, songB);
      const q = player.queues.get(guildId);
      q.djMode = true;
      q.player = fakePlayer();
      q.channel = { id: 'vc-fake' };
      q.connection = { joinConfig: { channelId: 'vc-fake' }, destroy() {}, subscribe() {}, on() {} };

      player.ensurePlaying(guildId, { id: 'vc-fake' });
      await waitFor(() => q.mixer, 2000, 'mezclador de A');
      drain(q.mixer);
      stub.calls.pcm[0].stream.write(constFrames(120000, 10000));
      await waitFor(() => stub.calls.pcm.length >= 2, 4000, 'entrante abierta');
      stub.calls.pcm[1].stream.write(constFrames(300000, 8000));
      await waitFor(() => q.mixer.mixing, 3000, 'cruce en marcha');

      player.skip(guildId);
      await waitFor(() => q.current?.title === 'SkB' && stub.calls.pcm.length === 3, 3000, 'el salto avanza a SkB');

      assert.ok(!q.transition || q.transition.songA.title === 'SkB', 'el cruce de SkA quedó cancelado');
      assert.equal(stub.calls.pcm[2].opts.filter, undefined, 'tras el salto, SkB suena con su tempo natural');
      assert.equal(q.tempoRatio, 1, 'sin atempo colgado del cruce cancelado');
      assert.equal(q.skipFlag, false, 'sin skipFlag colgado');
      assert.ok(stub.calls.procs[1].killed >= 1, 'la entrante cancelada se cierra');
    });
  } finally {
    stub.restore();
    player.destroyAll({ persist: false });
  }
});

test('sin BPM fiables no hay cruce: la pista termina en corte seco', async () => {
  const stub = stubPlayback();
  try {
    await withShortTransitions(async () => {
      const guildId = 'gTransNoBpm';
      // Sin bpm.seed: ninguna de las dos urls tiene BPM conocido.
      player.enqueue(guildId, S('NoBpmA', 3.5));
      player.enqueue(guildId, S('NoBpmB', 120));
      const q = player.queues.get(guildId);
      q.djMode = true;
      q.player = fakePlayer();
      q.channel = { id: 'vc-fake' };
      q.connection = { joinConfig: { channelId: 'vc-fake' }, destroy() {}, subscribe() {}, on() {} };

      player.ensurePlaying(guildId, { id: 'vc-fake' });
      await waitFor(() => q.transition, 2000, 'arma el cruce');
      await waitFor(() => !q.transition, 4000, 'lo cancela al ver que faltan BPM');

      assert.equal(stub.calls.pcm.length, 1, 'nunca abre la entrante sin BPM');
      assert.ok(q.mixer, 'el saliente sigue sonando con su mezclador');
      assert.equal(q.mixer.mixing, false, 'sin cruce en curso');
    });
  } finally {
    stub.restore();
    player.destroyAll({ persist: false });
  }
});

test.after(() => {
  bpm.ensure = origEnsure;
  player.destroyAll({ persist: false });
  fs.rmSync(TMP, { recursive: true, force: true });
});
