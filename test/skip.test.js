const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aísla los datos y evita lanzar yt-dlp/FFmpeg reales.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-skip-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';

const store = require('../lib/store');
const player = require('../lib/player');
const skipCmd = require('../commands/skip');

test.after(() => {
  player.destroyAll({ persist: false });
  store.flushAll();
  fs.rmSync(TMP, { recursive: true, force: true });
});

// Interacción falsa que captura la respuesta.
function fakeInteraction(guildId, userId, channelId = 'vc') {
  const sent = {};
  return {
    guildId,
    user: { id: userId },
    member: { voice: { channelId, channel: channelId ? { id: channelId } : null } },
    sent,
    reply: async (payload) => Object.assign(sent, typeof payload === 'string' ? { content: payload } : payload),
  };
}

// Cola con player falso: el salto no intenta abrir audio real.
function prepareQueue(guildId, memberIds = ['u1']) {
  const queue = player.getQueue(guildId);
  queue.player = { state: { status: 'playing', playbackDuration: 0 }, stop() {} };
  queue.current = { title: 'A', url: 'https://youtu.be/aaa', duration: 10, requestedBy: 'u1' };
  queue.channel = { id: 'vc', members: new Map(memberIds.map((id) => [id, { user: { bot: false } }])) };
  return queue;
}

test('salta directo, sin votación, haya pocos o muchos oyentes', async () => {
  const guildId = 'gSkipMany';
  const queue = prepareQueue(guildId, ['u1', 'u2', 'u3', 'u4', 'u5']);

  const it = fakeInteraction(guildId, 'u1');
  await skipCmd.execute(it);

  assert.match(it.sent.content, /saltada/);
  assert.equal(queue.skipFlag, true, 'skip() debe marcar el salto sin pedir mayoría');
});

test('quien no está en el canal del bot no puede saltar', async () => {
  const guildId = 'gSkipChannel';
  const queue = prepareQueue(guildId);

  const it = fakeInteraction(guildId, 'u1', 'otro-canal');
  await skipCmd.execute(it);

  assert.match(it.sent.content, /mismo canal/);
  assert.equal(queue.skipFlag, false, 'no debe saltar nada');
});

test('sin nada reproduciéndose responde error efímero', async () => {
  const guildId = 'gSkipIdle';
  const queue = player.getQueue(guildId);
  queue.current = null;

  const it = fakeInteraction(guildId, 'u1');
  await skipCmd.execute(it);

  assert.match(it.sent.content, /No hay nada/);
  assert.ok(it.sent.flags != null, 'debe ser efímero');
});
