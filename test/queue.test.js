const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aísla los datos y evita lanzar yt-dlp en los tests (patrón de test/*.test.js).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-queue-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';

const store = require('../lib/store');
const player = require('../lib/player');
const queueCmd = require('../commands/queue');

test.after(() => {
  player.destroyAll({ persist: false });
  store.flushAll();
  fs.rmSync(TMP, { recursive: true, force: true });
});

// Interacción falsa que captura lo que se responde.
function fakeInteraction(guildId, customId) {
  const sent = {};
  return {
    guildId,
    customId,
    sent,
    reply: async (payload) => Object.assign(sent, payload),
    update: async (payload) => Object.assign(sent, payload),
    deferUpdate: async () => {},
  };
}

test('las canciones de la cola se pueden medir para paginar', () => {
  const guildId = 'gPag';
  for (let i = 1; i <= 25; i++) {
    player.enqueue(guildId, { title: `Canción ${i}`, url: `https://youtu.be/id${i}`, duration: 100 });
  }
  const list = player.getList(player.queues.get(guildId));
  assert.equal(list.length, 25);
});

test('/queue muestra la primera página con botones (prev deshabilitado)', async () => {
  const it = fakeInteraction('gPag');
  await queueCmd.execute(it);

  const embed = it.sent.embeds[0].toJSON();
  assert.match(embed.title, /página 1\/3/);
  assert.match(embed.description, /▶️ 1\. Canción 1/);
  assert.match(embed.description, /10\. Canción 10/);
  assert.doesNotMatch(embed.description, /Canción 11/, 'la primera página solo muestra 10');

  const row = it.sent.components[0].toJSON();
  assert.equal(row.components.length, 3);
  assert.equal(row.components[0].disabled, true, 'en la primera página no hay anterior');
  assert.equal(row.components[2].disabled, false);
});

test('los botones de página cambian de página y agotan los límites', async () => {
  const it = fakeInteraction('gPag', 'queue:2');
  await queueCmd.handleButton(it);

  const embed = it.sent.embeds[0].toJSON();
  assert.match(embed.title, /página 3\/3/);
  assert.match(embed.description, /25\. Canción 25/);

  const row = it.sent.components[0].toJSON();
  assert.equal(row.components[0].disabled, false, 'hay anterior');
  assert.equal(row.components[2].disabled, true, 'en la última página no hay siguiente');
});

test('una página fuera de rango se recorta al rango válido', async () => {
  const it = fakeInteraction('gPag', 'queue:99');
  await queueCmd.handleButton(it);
  assert.match(it.sent.embeds[0].toJSON().title, /página 3\/3/);
});

test('/queue responde "cola vacía" si no hay nada', async () => {
  const it = fakeInteraction('gVacua');
  await queueCmd.execute(it);
  assert.match(it.sent.content, /cola está vacía/);
});
