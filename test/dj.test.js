const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Aísla los datos: nada toca .data/ real.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-dj-'));
process.env.DATA_DIR = TMP;
process.env.PREFETCH = 'false';
process.env.AUTO_RESUME = 'false';

const store = require('../lib/store');
const { checkDj, countListeners, hasDjRole, djRoleId } = require('../lib/dj');

test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const GUILD = 'gDj';

// Canal con `humans` personas (y un bot de más).
function channel(humans) {
  const members = new Map();
  for (let i = 0; i < humans; i++) members.set(`u${i}`, { user: { bot: false } });
  members.set('bot', { user: { bot: true } });
  return { members };
}

// Miembro falso: con rol DJ si `dj`, con permiso de moderador si `mod`.
function member({ dj = false, mod = false } = {}) {
  return {
    permissions: { has: () => mod },
    roles: { has: (id) => dj && id === 'djRol' },
    voice: { channelId: 'vc1', channel: channel(3) },
  };
}

test('sin rol de DJ configurado no se restringe nada', () => {
  assert.equal(djRoleId(GUILD), null);
  assert.equal(checkDj(member(), GUILD, channel(5)), null);
});

test('con rol configurado y 1 solo oyente no se restringe', () => {
  store.load('guilds', {})[GUILD] = { djRoleId: 'djRol' };
  assert.equal(djRoleId(GUILD), 'djRol');
  assert.equal(checkDj(member(), GUILD, channel(1)), null);
});

test('con rol configurado y 2+ oyentes, sin rol de DJ se bloquea', () => {
  const error = checkDj(member(), GUILD, channel(3));
  assert.ok(error, 'debe devolver un mensaje de error');
  assert.match(error, /DJ/);
});

test('con rol configurado y 2+ oyentes, el DJ pasa', () => {
  assert.equal(checkDj(member({ dj: true }), GUILD, channel(3)), null);
});

test('un moderador (Gestionar servidor) siempre pasa', () => {
  assert.equal(checkDj(member({ mod: true }), GUILD, channel(3)), null);
});

test('countListeners ignora los bots y soporta mapas reales', () => {
  assert.equal(countListeners(channel(2)), 2);
  assert.equal(countListeners(channel(0)), 0);
  assert.equal(countListeners(null), 0);
});

test('hasDjRole sin miembro no da por bueno el acceso', () => {
  assert.equal(hasDjRole(null, GUILD), false);
});
