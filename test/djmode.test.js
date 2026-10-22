const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aislamiento: directorio de datos temporal y sin prefetch ni reanudación (lanzarían yt-dlp).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-djmode-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';
// Este archivo prueba el relleno de la sesión DJ, no las transiciones: se
// desactivan para que playCurrent use el camino normal (con dobles de yt-dlp).
process.env.TRANSITIONS = 'false';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const djmode = require('../lib/djmode');
const player = require('../lib/player');
const library = require('../lib/library');
const store = require('../lib/store');
const ytdlp = require('../lib/ytdlp');
const { createAudioResource, StreamType } = require('@discordjs/voice');
const { Readable } = require('node:stream');

// Canción de prueba: título `T<id>` y url única.
const S = (id, duration = 200) => ({ title: `T${id}`, url: `https://youtu.be/${id}`, duration });

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));

// Doble de yt-dlp sin red ni binarios: relacionadas simuladas y streams falsos.
function stubYtdlp({ related = [] } = {}) {
  const orig = {
    resolveRelated: ytdlp.resolveRelated,
    openStream: ytdlp.openStream,
    resourceFromOpened: ytdlp.resourceFromOpened,
  };
  const calls = { related: 0, opens: 0 };
  ytdlp.resolveRelated = async (_seed, limit = 0) => {
    calls.related++;
    return related.slice(0, limit);
  };
  ytdlp.openStream = async () => {
    calls.opens++;
    return { proc: { kill() {} }, stream: null, type: null };
  };
  ytdlp.resourceFromOpened = () => ({
    resource: createAudioResource(new Readable({ read() {} }), { inputType: StreamType.Opus }),
    procs: [],
  });
  return {
    calls,
    restore() {
      ytdlp.resolveRelated = orig.resolveRelated;
      ytdlp.openStream = orig.openStream;
      ytdlp.resourceFromOpened = orig.resourceFromOpened;
    },
  };
}

// Para reproducciones en curso y borra las colas sin persistir (cada test es un mundo).
function stopAll() {
  for (const q of player.queues.values()) {
    try {
      q.player.stop?.(true);
    } catch {}
  }
  player.destroyAll({ persist: false });
}

beforeEach(() => {
  player.destroyAll({ persist: false });
});

// --- Selección pura (sin red) ---

test('pickBlock llena el bloque con favoritos y playlists y devuelve semilla', () => {
  const favs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => S(id));
  const playlistSongs = ['p1', 'p2', 'p3', 'p4'].map((id) => S(id));
  const { songs, seed } = djmode.pickBlock({ favs, playlistSongs, limit: 6 });

  assert.equal(seed, 'https://youtu.be/a', 'sin nada sonando, la semilla es un favorito');
  // 6 - 2 huecos de descubrimiento = 4 de biblioteca: 2 favoritos + 2 de playlists.
  assert.equal(songs.length, 4);
  assert.equal(songs.filter((s) => favs.some((f) => f.url === s.url)).length, 2);
  assert.equal(songs.filter((s) => playlistSongs.some((p) => p.url === s.url)).length, 2);
  const urls = songs.map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length, 'sin duplicados');
});

test('pickBlock no repite nada de la cola, el historial ni lo ya elegido', () => {
  const favs = ['a', 'b', 'c'].map((id) => S(id));
  const { songs, seed } = djmode.pickBlock({
    favs,
    limit: 6,
    queueUrls: ['https://youtu.be/a'],
    picked: ['https://youtu.be/b'],
    history: [S('c')],
  });
  assert.deepEqual(songs, [], 'los tres favoritos ya están vistos');
  assert.equal(seed, 'https://youtu.be/c', 'la semilla sale del historial reciente');
});

test('pickBlock respeta la duración máxima permitida', () => {
  const favs = [S('short', 100), S('long', 5000)];
  const { songs } = djmode.pickBlock({ favs, limit: 6, maxDuration: 300 });
  assert.deepEqual(
    songs.map((s) => s.url),
    ['https://youtu.be/short'],
  );
});

test('pickBlock elige la semilla: actual > historial > favorito; sin nada, null', () => {
  const favs = [S('f1')];
  assert.equal(djmode.pickBlock({ favs, current: S('now'), history: [S('h1')] }).seed, 'https://youtu.be/now');
  assert.equal(djmode.pickBlock({ favs, history: [S('h1')] }).seed, 'https://youtu.be/h1');
  assert.equal(djmode.pickBlock({ favs }).seed, 'https://youtu.be/f1');
  const vacio = djmode.pickBlock({});
  assert.equal(vacio.seed, null);
  assert.deepEqual(vacio.songs, []);
  assert.deepEqual(vacio.rest, []);
});

test('pickBlock con biblioteca vacía solo aporta la semilla (la completa el descubrimiento)', () => {
  const { songs, seed, rest } = djmode.pickBlock({ favs: [], playlistSongs: [], history: [S('h1')] });
  assert.deepEqual(songs, []);
  assert.deepEqual(rest, []);
  assert.equal(seed, 'https://youtu.be/h1');
});

test('libraryFor y sessionSummary resumen la biblioteca del usuario', () => {
  const u = 'uLibSummary';
  library.addFav(u, S('f1'));
  library.addFav(u, S('f2'));
  library.savePlaylist(u, 'viajes', [S('p1'), S('p2'), S('p3')]);

  const { favs, playlistSongs } = djmode.libraryFor(u);
  assert.equal(favs.length, 2);
  assert.equal(playlistSongs.length, 3);
  assert.deepEqual(djmode.sessionSummary(u), { favs: 2, playlists: 1, playlistSongs: 3 });
});

// --- Integración con el reproductor ---

test('setDjMode activo arma el primer bloque desde la biblioteca y arranca', async () => {
  const stub = stubYtdlp();
  try {
    const guildId = 'gDjOn';
    const u = 'uDjOn';
    for (const id of ['f1', 'f2', 'f3', 'f4']) library.addFav(u, S(id));

    player.setDjMode(guildId, true, u, null);
    await tick();

    const q = player.queues.get(guildId);
    assert.equal(q.djMode, true);
    assert.equal(q.djUserId, u);
    assert.ok(q.current, 'la sesión debe arrancar con una canción');
    assert.equal(q.songs.length, 3, 'bloque de 4: una sonando y tres en espera');
    assert.equal(stub.calls.related, 1, 'pide relacionadas para completar el bloque');
    assert.equal(q.djPicked.length, 4, 'la sesión recuerda lo que ya pinchó');
    const urls = [q.current, ...q.songs].map((s) => s.url);
    assert.equal(new Set(urls).size, urls.length, 'sin repetir');
  } finally {
    stub.restore();
    stopAll();
  }
});

test('al bajar a 2 o menos en espera, el DJ pide otro bloque sin esperar a vaciarse', async () => {
  const stub = stubYtdlp();
  try {
    const guildId = 'gDjLow';
    const u = 'uDjLow';
    for (const id of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']) library.addFav(u, S(id));
    player.enqueue(guildId, S('a'));
    player.enqueue(guildId, S('b'));
    player.enqueue(guildId, S('c'));
    const q = player.queues.get(guildId);
    q.djMode = true;
    q.djUserId = u;

    q.player.emit('idle'); // fin de pista: A → B y queda solo [C] en espera
    await tick();

    assert.equal(q.current.title, 'Tb', 'avanza a la siguiente');
    assert.equal(q.songs[0].url, 'https://youtu.be/c', 'la espera se conserva');
    assert.equal(q.songs.length, 7, 'espera + bloque completo de 6');
    assert.equal(stub.calls.related, 1, 'un solo descubrimiento por bloque');
    const urls = [q.current, ...q.songs].map((s) => s.url);
    assert.equal(new Set(urls).size, urls.length, 'sin repetir');
  } finally {
    stub.restore();
    stopAll();
  }
});

test('sin el modo DJ no se rellena nada al acabar la pista', async () => {
  const stub = stubYtdlp();
  try {
    const guildId = 'gNoDj';
    player.enqueue(guildId, S('a'));
    player.enqueue(guildId, S('b'));
    const q = player.queues.get(guildId);

    q.player.emit('idle');
    await tick();

    assert.equal(q.current.title, 'Tb');
    assert.equal(q.songs.length, 0, 'nadie rellena la cola');
    assert.equal(stub.calls.related, 0, 'sin llamadas a relacionadas');
  } finally {
    stub.restore();
    stopAll();
  }
});

test('con el modo DJ activo manda el DJ sobre el autoplay', async () => {
  const stub = stubYtdlp({ related: [S('rel')] });
  try {
    const guildId = 'gDjPrev';
    const u = 'uDjPrev';
    library.addFav(u, S('favx'));
    player.enqueue(guildId, S('only'));
    const q = player.queues.get(guildId);
    q.history.push(S('only')); // estuvo reproducida: sirve de semilla
    q.autoplay = true;
    q.djMode = true;
    q.djUserId = u;

    q.player.emit('idle'); // cola vacía tras el fin
    await tick();

    assert.equal(stub.calls.related, 1, 'solo rellena el DJ: el autoplay no interviene');
    const list = player.getList(q).map((s) => s.url);
    assert.ok(list.includes('https://youtu.be/favx'), 'el bloque incluye la biblioteca');
    assert.ok(list.includes('https://youtu.be/rel'), 'y el descubrimiento');
    assert.ok(q.current, 'la sesión sigue sonando');
  } finally {
    stub.restore();
    stopAll();
  }
});

test('setDjMode persiste el estado del servidor y la sesión en cola', async () => {
  const stub = stubYtdlp();
  try {
    const guildId = 'gDjPersist';
    player.enqueue(guildId, S('k'));
    player.setDjMode(guildId, true, 'uPersist', null);
    await tick(); // deja terminar el primer bloque (vacío: sin biblioteca)

    store.flushAll();
    const saved = store.readJson('guilds', {})[guildId];
    assert.equal(saved.djMode, true);
    assert.equal(saved.djUserId, 'uPersist');

    const q = player.queues.get(guildId);
    q.djPicked.push('https://youtu.be/x');
    player.persistQueues();
    store.flush('queues');
    const qs = store.readJson('queues', {})[guildId];
    assert.equal(qs.djMode, true);
    assert.deepEqual(qs.djPicked, ['https://youtu.be/x']);
  } finally {
    stub.restore();
    stopAll();
  }
});

test('setDjMode off desactiva y limpia la sesión', () => {
  const guildId = 'gDjOff';
  player.enqueue(guildId, S('k'));
  const q = player.queues.get(guildId);
  q.djMode = true;
  q.djPicked = ['https://youtu.be/z'];

  player.setDjMode(guildId, false);
  assert.equal(q.djMode, false);
  assert.deepEqual(q.djPicked, [], 'la sesión empieza de cero al reactivar');

  store.flushAll();
  assert.equal(store.readJson('guilds', {})[guildId].djMode, false);
});

// --- Comando ---

test('/djmode estado:on resume la biblioteca y activa el modo', async () => {
  const stub = stubYtdlp();
  try {
    const cmd = require('../commands/djmode');
    const u = 'uDjCmdOn';
    library.addFav(u, S('c1'));

    const sent = {};
    const it = {
      guildId: 'gDjCmdOn',
      user: { id: u },
      member: { voice: { channel: null } }, // en producción interactionCreate exige canal de voz
      options: { getString: () => 'on' },
      reply: async (payload) => Object.assign(sent, typeof payload === 'string' ? { content: payload } : payload),
    };
    await cmd.execute(it);
    await tick();

    assert.match(sent.content, /Modo DJ \*\*activado\*\*/);
    assert.match(sent.content, /\*\*1\*\* favoritos/, 'informa de la biblioteca que alimenta la sesión');
    assert.equal(player.queues.get('gDjCmdOn').djMode, true);
  } finally {
    stub.restore();
    stopAll();
  }
});

test('/djmode estado:off desactiva el modo', async () => {
  const cmd = require('../commands/djmode');
  const sent = {};
  const it = {
    guildId: 'gDjCmdOff',
    user: { id: 'uDjCmdOff' },
    member: { voice: { channel: null } },
    options: { getString: () => 'off' },
    reply: async (payload) => Object.assign(sent, typeof payload === 'string' ? { content: payload } : payload),
  };
  await cmd.execute(it);

  assert.match(sent.content, /desactivado/);
  assert.equal(player.queues.get('gDjCmdOff').djMode, false);
});

test.after(() => {
  stopAll();
  store.flushAll();
  fs.rmSync(TMP, { recursive: true, force: true });
});
