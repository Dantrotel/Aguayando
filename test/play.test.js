const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aísla los datos y evita lanzar yt-dlp/FFmpeg reales.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-play-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';

const ytdlp = require('../lib/ytdlp');
const store = require('../lib/store');
const player = require('../lib/player');
const playCmd = require('../commands/play');

const origSearch = ytdlp.search;
const origResolve = ytdlp.resolve;

const RESULTS = [
  { title: 'Resultado A', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', duration: 100, thumbnail: null },
  { title: 'Resultado B', url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', duration: 200, thumbnail: null },
];

test.after(() => {
  ytdlp.search = origSearch;
  ytdlp.resolve = origResolve;
  player.destroyAll({ persist: false });
  store.flushAll();
  fs.rmSync(TMP, { recursive: true, force: true });
});

// Interacción falsa que captura la respuesta.
function fakeInteraction(guildId, userId, query) {
  const sent = {};
  return {
    guildId,
    user: { id: userId },
    member: { voice: { channelId: 'vc', channel: { id: 'vc' } } },
    options: { getString: () => query },
    sent,
    deferReply: async () => {},
    editReply: async (payload) => Object.assign(sent, typeof payload === 'string' ? { content: payload } : payload),
    reply: async (payload) => Object.assign(sent, typeof payload === 'string' ? { content: payload } : payload),
    update: async (payload) => Object.assign(sent, payload),
  };
}

// Cola con player falso: evita que ensurePlaying intente abrir audio real.
function prepareQueue(guildId) {
  const queue = player.getQueue(guildId);
  queue.player = {
    state: { status: 'playing', playbackDuration: 0 },
    stop() {},
    play() {},
    pause() {},
    unpause() {
      return true;
    },
  };
  return queue;
}

test('una búsqueda por texto abre un selector con los resultados', async () => {
  ytdlp.search = async () => RESULTS;
  const guildId = 'gSel';
  prepareQueue(guildId);

  const it = fakeInteraction(guildId, 'u1', 'una busqueda libre');
  await playCmd.execute(it);

  assert.match(it.sent.content, /Elige una canción/);
  const row = it.sent.components[0].toJSON();
  assert.equal(row.components[0].type, 3, 'debe ser un menú de selección');
  assert.equal(row.components[0].options.length, 2);
  assert.match(row.components[0].options[0].label, /Resultado A/);
  // Nada encolado hasta que se elija.
  assert.equal(player.queues.get(guildId).current, null);
});

test('al elegir una opción se encola esa canción y desaparece el selector', async () => {
  const queue = prepareQueue('gSel');
  const it = fakeInteraction('gSel', 'u1', null);
  it.customId = 'play:select:u1';
  it.values = ['1'];

  await playCmd.handleSelect(it);

  assert.equal(queue.current.title, 'Resultado B', 'debe encolar la opción elegida (índice 1)');
  assert.equal(queue.current.requestedBy, 'u1');
  assert.match(it.sent.content, /Reproduciendo: \*\*Resultado B\*\*/);
  assert.deepEqual(it.sent.components, [], 'el selector se retira');
});

test('otro usuario no puede elegir en el selector ajeno', async () => {
  const queue = prepareQueue('gSel');
  const before = queue.current;

  const it = fakeInteraction('gSel', 'intruso', null);
  it.customId = 'play:select:u1';
  it.values = ['0'];

  await playCmd.handleSelect(it);

  assert.match(it.sent.content, /Solo quien usó \/play/);
  assert.equal(queue.current, before, 'no debe encolar nada');
});

test('un selector caducado responde que se use /play otra vez', async () => {
  const it = fakeInteraction('gSel2', 'u2', null);
  it.customId = 'play:select:u2';
  it.values = ['0'];
  await playCmd.handleSelect(it);
  assert.match(it.sent.content, /caducó/);
});

test('una URL se reproduce directamente, sin selector', async () => {
  ytdlp.search = async () => {
    throw new Error('no debe buscar si es URL');
  };
  ytdlp.resolve = async () => ({ title: 'Directa por URL', url: 'https://youtu.be/directo1', duration: 90 });
  prepareQueue('gUrl');

  const it = fakeInteraction('gUrl', 'u3', 'https://youtu.be/directo1');
  await playCmd.execute(it);

  assert.equal(it.sent.content, '🎶 Reproduciendo: **Directa por URL**');
  assert.equal(it.sent.components, undefined, 'sin selector');
});
