const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aísla los datos y evita lanzar yt-dlp/FFmpeg reales.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-vote-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';

const store = require('../lib/store');
const player = require('../lib/player');

test.after(() => {
  player.destroyAll({ persist: false });
  store.flushAll();
  fs.rmSync(TMP, { recursive: true, force: true });
});

// Canal de voz falso con los oyentes indicados (todos humanos).
function voiceChannel(ids) {
  return {
    id: 'vc',
    members: new Map(ids.map((id) => [id, { user: { bot: false } }])),
  };
}

// Cola con player falso: el salto no intenta abrir audio real.
function prepareQueue(guildId, ids) {
  const queue = player.getQueue(guildId);
  queue.player = { state: { status: 'playing', playbackDuration: 0 }, stop() {} };
  queue.current = { title: 'A', url: 'https://youtu.be/aaa', duration: 10, requestedBy: 'u1' };
  queue.channel = voiceChannel(ids);
  return queue;
}

test('con menos de 3 oyentes el salto es directo (sin votos)', () => {
  const guildId = 'gVote1';
  const queue = prepareQueue(guildId, ['u1', 'u2']);

  const res = player.registerSkipVote(guildId, 'u1', null);

  assert.equal(res.skipped, true);
  assert.equal(queue.skipVotes.size, 0);
  assert.equal(queue.skipFlag, true, 'skip() marca el salto');
});

test('con 3+ oyentes hace falta mayoría', () => {
  const guildId = 'gVote3';
  const queue = prepareQueue(guildId, ['u1', 'u2', 'u3']);

  const first = player.registerSkipVote(guildId, 'u1', null);
  assert.equal(first.skipped, false, '1 de 3 no es mayoría');
  assert.deepEqual([first.votes, first.needed], [1, 2]);

  const second = player.registerSkipVote(guildId, 'u2', null);
  assert.equal(second.skipped, true, '2 de 3 sí es mayoría');
  assert.equal(queue.skipVotes.size, 0, 'los votos se limpian al saltar');
});

test('quien no está en el canal del bot no vota', () => {
  const guildId = 'gVote4';
  const queue = prepareQueue(guildId, ['u1', 'u2', 'u3']);

  const res = player.registerSkipVote(guildId, 'fuera', null);

  assert.equal(res.skipped, false);
  assert.equal(res.reason, 'wrong-channel');
  assert.equal(queue.skipVotes.size, 0, 'el voto no se cuenta');
});

test('los votos caducan al cambiar de pista', () => {
  const guildId = 'gVote5';
  player.enqueue(guildId, { title: 'Única', url: 'https://youtu.be/uuu', duration: 5 });
  const queue = player.queues.get(guildId);
  queue.channel = voiceChannel(['u1', 'u2', 'u3']);

  player.registerSkipVote(guildId, 'u1', null);
  assert.equal(queue.skipVotes.size, 1);

  // Fin de pista real (player de @discordjs/voice): onTrackEnd limpia los votos.
  queue.player.emit('idle');
  assert.equal(queue.skipVotes.size, 0);
});
