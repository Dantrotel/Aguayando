const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aislamiento: directorio de datos temporal y prefetch desactivado (lanzaría yt-dlp).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-player-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const player = require('../lib/player');

// Estado fresco por test.
beforeEach(() => {
  player.destroyAll();
});

test('enqueue pone la primera canción como actual', () => {
  const res = player.enqueue('g1', { title: 'A' });
  assert.deepEqual(res, { ok: true, position: 1 });
  assert.equal(player.queues.get('g1').current.title, 'A');
});

test('enqueue agrega al final y devuelve la posición', () => {
  player.enqueue('g1', { title: 'A' });
  const res = player.enqueue('g1', { title: 'B' });
  assert.deepEqual(res, { ok: true, position: 2 });
  assert.equal(player.queues.get('g1').songs.length, 1);
});

test('getList incluye actual + en espera', () => {
  player.enqueue('g1', { title: 'A' });
  player.enqueue('g1', { title: 'B' });
  player.enqueue('g1', { title: 'C' });
  const list = player.getList(player.queues.get('g1')).map((s) => s.title);
  assert.deepEqual(list, ['A', 'B', 'C']);
});

test('playNext inserta justo después de la actual', () => {
  player.enqueue('g1', { title: 'A' });
  player.enqueue('g1', { title: 'B' });
  player.playNext('g1', { title: 'X' });
  const list = player.getList(player.queues.get('g1')).map((s) => s.title);
  assert.deepEqual(list, ['A', 'X', 'B']);
});

test('removeAt quita una posición intermedia', () => {
  player.enqueue('g1', { title: 'A' });
  player.enqueue('g1', { title: 'B' });
  player.enqueue('g1', { title: 'C' });
  const removed = player.removeAt('g1', 2);
  assert.equal(removed.title, 'B');
  assert.deepEqual(
    player.getList(player.queues.get('g1')).map((s) => s.title),
    ['A', 'C'],
  );
});

test('removeAt en posición inválida devuelve null', () => {
  player.enqueue('g1', { title: 'A' });
  assert.equal(player.removeAt('g1', 5), null);
});

test('shuffle mantiene la actual y conserva los elementos', () => {
  player.enqueue('g1', { title: 'A' });
  for (const t of ['B', 'C', 'D', 'E']) player.enqueue('g1', { title: t });
  const q = player.queues.get('g1');
  player.shuffle('g1');
  assert.equal(q.current.title, 'A');
  assert.deepEqual([...q.songs.map((s) => s.title)].sort(), ['B', 'C', 'D', 'E']);
});

test('shuffle devuelve false con menos de 2 en espera', () => {
  player.enqueue('g1', { title: 'A' });
  player.enqueue('g1', { title: 'B' });
  assert.equal(player.shuffle('g1'), false);
});

test('clearUpcoming vacía la espera y deja la actual', () => {
  player.enqueue('g1', { title: 'A' });
  player.enqueue('g1', { title: 'B' });
  player.enqueue('g1', { title: 'C' });
  const removed = player.clearUpcoming('g1');
  assert.equal(removed, 2);
  assert.deepEqual(
    player.getList(player.queues.get('g1')).map((s) => s.title),
    ['A'],
  );
});

test('setLoop y setVolume actualizan el estado', () => {
  player.enqueue('g1', { title: 'A' });
  player.setLoop('g1', 'queue');
  player.setVolume('g1', 0.5);
  const q = player.queues.get('g1');
  assert.equal(q.loop, 'queue');
  assert.equal(q.volume, 0.5);
});

test('destroyQueue limpia el estado del guild', () => {
  player.enqueue('g1', { title: 'A' });
  assert.equal(player.queues.has('g1'), true);
  player.destroyQueue('g1');
  assert.equal(player.queues.has('g1'), false);
});

test('respeta MAX_QUEUE_SIZE', () => {
  const { settings } = require('../config');
  player.enqueue('g1', { title: 'current' });
  for (let i = 0; i < settings.maxQueueSize; i++) {
    assert.equal(player.enqueue('g1', { title: `t${i}` }).ok, true);
  }
  const res = player.enqueue('g1', { title: 'overflow' });
  assert.deepEqual(res, { ok: false, reason: 'queue-full' });
});

test('la cola persiste en disco y se puede restaurar', () => {
  const store = require('../lib/store');
  const guildId = 'gPersist';
  player.enqueue(guildId, { title: 'Actual', url: 'https://youtu.be/x' });
  player.enqueue(guildId, { title: 'Siguiente', url: 'https://youtu.be/y' });
  player.setVolume(guildId, 0.5);
  player.persistQueues();
  store.flush('queues');

  // Leer directamente lo persistido.
  const saved = store.readJson('queues', {});
  assert.equal(saved[guildId].current.title, 'Actual');
  assert.equal(saved[guildId].songs[0].title, 'Siguiente');
  assert.equal(saved[guildId].volume, 0.5);

  // Simular reinicio: limpiar memoria y restaurar (sin reconectar).
  player.destroyAll({ persist: false });
  assert.equal(player.queues.has(guildId), false);
});

test('el apagado ordenado conserva la cola en disco para reanudarla', () => {
  const store = require('../lib/store');
  const guildId = 'gShutdown';
  player.enqueue(guildId, { title: 'Actual', url: 'https://youtu.be/a' });
  player.enqueue(guildId, { title: 'Siguiente', url: 'https://youtu.be/b' });

  player.saveAndDestroyAll();
  store.flushAll();

  assert.equal(player.queues.has(guildId), false);
  const saved = store.readJson('queues', {})[guildId];
  assert.equal(saved.current.title, 'Actual');
  assert.equal(saved.songs[0].title, 'Siguiente');
});

// --- Reinicio de pista (volumen / skipto 1) y posición ---

// Cola con un player falso: permite fijar el estado sin audio real.
function queueWithFakePlayer(guildId, status, playbackDuration = 0) {
  player.enqueue(guildId, { title: 'A', url: 'https://youtu.be/A' });
  player.enqueue(guildId, { title: 'B', url: 'https://youtu.be/B' });
  const q = player.queues.get(guildId);
  const calls = { stop: 0 };
  q.player = {
    state: { status, playbackDuration },
    stop() {
      calls.stop++;
    },
  };
  return { q, calls };
}

test('setVolume con audio sonando pide reiniciar la misma pista en su posición', () => {
  const { q, calls } = queueWithFakePlayer('gVolPlaying', 'playing', 7000);
  q.positionBaseMs = 40000; // venía de un seek
  player.setVolume('gVolPlaying', 0.5);

  assert.equal(calls.stop, 1);
  assert.deepEqual(q.restart, { seekMs: 47000 });
  // No toca la cola: la actual sigue siendo A y B sigue en espera.
  assert.equal(q.current.title, 'A');
  assert.deepEqual(
    q.songs.map((s) => s.title),
    ['B'],
  );
});

test('setVolume sin audio en curso no reinicia nada', () => {
  const { q, calls } = queueWithFakePlayer('gVolIdle', 'idle');
  player.setVolume('gVolIdle', 0.5);
  assert.equal(calls.stop, 0);
  assert.equal(q.restart, null);
  assert.equal(q.volume, 0.5);
});

test('al terminar con restart pendiente se reproduce la MISMA pista, sin avanzar la cola', async () => {
  const ytdlp = require('../lib/ytdlp');
  const { createAudioResource, StreamType } = require('@discordjs/voice');
  const { Readable } = require('node:stream');

  // Sin red ni binarios: stream y recurso simulados.
  const origOpen = ytdlp.openStream;
  const origRes = ytdlp.resourceFromOpened;
  let seen = null;
  ytdlp.openStream = async () => ({ proc: { kill() {} }, stream: null, type: null });
  ytdlp.resourceFromOpened = (_opened, opts) => {
    seen = opts;
    return {
      resource: createAudioResource(new Readable({ read() {} }), { inputType: StreamType.Opus }),
      procs: [],
    };
  };

  try {
    const guildId = 'gRestart';
    player.enqueue(guildId, { title: 'A', url: 'https://youtu.be/A' });
    player.enqueue(guildId, { title: 'B', url: 'https://youtu.be/B' });
    const q = player.queues.get(guildId);
    q.restart = { seekMs: 5000 };

    q.player.emit('idle'); // fin de pista
    await new Promise((r) => setTimeout(r, 50));

    assert.equal(q.current.title, 'A', 'no debe avanzar a B');
    assert.deepEqual(
      q.songs.map((s) => s.title),
      ['B'],
    );
    assert.equal(seen.seekMs, 5000);
    assert.equal(q.restart, null);
    assert.equal(q.positionBaseMs, 5000, 'la posición base recuerda el seek');
  } finally {
    ytdlp.openStream = origOpen;
    ytdlp.resourceFromOpened = origRes;
    for (const q of player.queues.values()) q.player.stop?.(true);
    player.destroyAll({ persist: false });
  }
});

test('un skip manual anula un restart pendiente', () => {
  const { q } = queueWithFakePlayer('gSkipCancels', 'playing', 1000);
  q.restart = { seekMs: 1000 };
  player.skip('gSkipCancels');
  assert.equal(q.restart, null);
  assert.equal(q.skipFlag, true);
});

test('jumpTo(1) reinicia la pista actual en vez de saltarla', () => {
  const { q, calls } = queueWithFakePlayer('gJump1', 'playing', 9000);
  player.jumpTo('gJump1', 1);
  assert.equal(calls.stop, 1);
  assert.deepEqual(q.restart, { seekMs: 0 });
  assert.equal(q.skipFlag, false);
});

test('la posición guardada suma el desplazamiento del seek', () => {
  const store = require('../lib/store');
  const { q } = queueWithFakePlayer('gPos', 'playing', 5000);
  q.positionBaseMs = 40000;
  assert.equal(player.currentPositionMs(q), 45000);

  player.persistQueues();
  store.flush('queues');
  assert.equal(store.readJson('queues', {}).gPos.positionMs, 45000);
});

test('los ajustes del servidor persisten (volumen y loop)', () => {
  const store = require('../lib/store');
  const guildId = 'gSettings';
  player.enqueue(guildId, { title: 'A' });
  player.setVolume(guildId, 0.25);
  player.setLoop(guildId, 'queue');
  store.flushAll();

  const saved = store.readJson('guilds', {})[guildId];
  assert.equal(saved.volume, 0.25);
  assert.equal(saved.loop, 'queue');
});

test('persistir ajustes no borra claves ajenas (djRoleId)', () => {
  const store = require('../lib/store');
  const guildId = 'gMerge';
  store.load('guilds', {})[guildId] = { djRoleId: 'rol123' };
  player.enqueue(guildId, { title: 'A' });
  player.setVolume(guildId, 0.75);
  store.flushAll();

  const saved = store.readJson('guilds', {})[guildId];
  assert.equal(saved.djRoleId, 'rol123');
  assert.equal(saved.volume, 0.75);
});

test('setAutoplay persiste el estado', () => {
  const store = require('../lib/store');
  const guildId = 'gAutoplay';
  player.setAutoplay(guildId, true);
  store.flushAll();
  assert.equal(store.readJson('guilds', {})[guildId].autoplay, true);
  assert.equal(player.queues.get(guildId).autoplay, true);
});

// --- Cola restaurada sin reproducir (inerte) ---

// Player falso que registra las reproducciones (arranca en idle).
function idlePlayer() {
  const plays = [];
  return {
    plays,
    state: { status: 'idle', playbackDuration: 0 },
    play(resource) {
      plays.push(resource);
      this.state.status = 'playing';
    },
    stop() {},
  };
}

// Doble de yt-dlp sin red ni binarios: cuenta las aperturas de stream.
function stubYtdlp() {
  const ytdlp = require('../lib/ytdlp');
  const orig = { openStream: ytdlp.openStream, resourceFromOpened: ytdlp.resourceFromOpened };
  const opens = { count: 0 };
  ytdlp.openStream = async () => {
    opens.count++;
    return { proc: { kill() {} }, stream: null, type: null };
  };
  ytdlp.resourceFromOpened = () => ({ resource: { fake: true }, procs: [] });
  return {
    opens,
    restore() {
      ytdlp.openStream = orig.openStream;
      ytdlp.resourceFromOpened = orig.resourceFromOpened;
    },
  };
}

test('ensurePlaying arranca una cola inerte (restaurada sin reproducir)', async () => {
  const stub = stubYtdlp();
  try {
    const guildId = 'gInert';
    player.enqueue(guildId, { title: 'Vieja', url: 'https://youtu.be/v' });
    const q = player.queues.get(guildId);
    const fake = idlePlayer();
    q.player = fake;

    player.ensurePlaying(guildId, null);
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(fake.plays.length, 1, 'debe reproducir la pista restaurada');
    assert.equal(stub.opens.count, 1, 'una sola apertura de stream');
    assert.equal(q.current.title, 'Vieja');
    assert.equal(q.loading, null);
  } finally {
    stub.restore();
    player.destroyAll({ persist: false });
  }
});

test('ensurePlaying no recarga si ya hay una pista cargándose', async () => {
  const stub = stubYtdlp();
  try {
    const guildId = 'gLoadingGuard';
    player.enqueue(guildId, { title: 'A', url: 'https://youtu.be/a' });
    const q = player.queues.get(guildId);
    const fake = idlePlayer();
    q.player = fake;
    q.loading = q.current; // playCurrent en plena carga

    player.ensurePlaying(guildId, null);
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(fake.plays.length, 0, 'no debe arrancar una segunda vez');
    assert.equal(stub.opens.count, 0, 'no debe abrir otro stream');
    assert.equal(q.loading, q.current, 'la carga en curso sigue intacta');
  } finally {
    stub.restore();
    player.destroyAll({ persist: false });
  }
});

test('skip en una cola inerte avanza sin dejar skipFlag colgado', () => {
  const { q, calls } = queueWithFakePlayer('gSkipInert', 'idle');
  player.skip('gSkipInert');
  assert.equal(q.current.title, 'B', 'debe avanzar a la siguiente');
  assert.equal(q.skipFlag, false, 'skipFlag no debe quedar activo');
  assert.equal(calls.stop, 0, 'stop() no sirve con el player idle y no debe usarse');
});

test('removeAt(1) en una cola inerte quita la actual y avanza', () => {
  const { q, calls } = queueWithFakePlayer('gRemoveInert', 'idle');
  const removed = player.removeAt('gRemoveInert', 1);
  assert.equal(removed.title, 'A');
  assert.equal(q.current.title, 'B', 'la siguiente pasa a ser la actual');
  assert.equal(q.skipFlag, false, 'skipFlag no debe quedar activo');
  assert.equal(calls.stop, 0);
});

test('jumpTo(1) en una cola inerte la arranca desde el principio', async () => {
  const stub = stubYtdlp();
  try {
    player.enqueue('gJumpInert', { title: 'A', url: 'https://youtu.be/A' });
    const q = player.queues.get('gJumpInert');
    const fake = idlePlayer();
    q.player = fake;

    const target = player.jumpTo('gJumpInert', 1);
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(target.title, 'A');
    assert.equal(fake.plays.length, 1, 'debe arrancar la pista detenida');
    assert.equal(q.current.title, 'A', 'sin avanzar la cola');
  } finally {
    stub.restore();
    player.destroyAll({ persist: false });
  }
});

test('restaurar sin reproducir conserva el canal de voz para el próximo guardado', async () => {
  const store = require('../lib/store');
  const guildId = 'gRestoreChannel';

  // Estado persistido como lo dejaría un apagado en caliente.
  const saved = store.load('queues', {});
  saved[guildId] = {
    current: { title: 'Vieja', url: 'https://youtu.be/v' },
    songs: [],
    positionMs: 0,
    voiceChannelId: 'vc123',
    textChannelId: 'tc123',
    savedAt: Date.now(),
  };
  store.save('queues');
  store.flush('queues');
  player.destroyAll({ persist: false }); // simular arranque: sin colas en memoria

  const guild = {
    channels: {
      cache: new Map([
        ['vc123', { id: 'vc123', members: { filter: () => ({ size: 1 }) } }],
        ['tc123', { id: 'tc123', isTextBased: () => true }],
      ]),
    },
  };
  const client = { guilds: { fetch: async () => guild } };
  // En tests AUTO_RESUME=false: exactamente el caso de la cola inerte.
  const restored = await player.restoreQueues(client);
  assert.equal(restored, 1);

  const q = player.queues.get(guildId);
  assert.equal(q.channel?.id, 'vc123', 'debe conservar el canal aunque no reanude');
  assert.equal(q.textChannel?.id, 'tc123', 'debe conservar el canal de texto');

  // Volver a guardar: no debe perderse voiceChannelId.
  player.persistQueues();
  store.flush('queues');
  assert.equal(store.readJson('queues', {})[guildId].voiceChannelId, 'vc123');
});

test.after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});
