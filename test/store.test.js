const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Directorio temporal aislado para estos tests (antes de requerir los módulos).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-store-'));
process.env.DATA_DIR = TMP;

const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('../lib/store');

test('DATA_DIR apunta al directorio temporal', () => {
  assert.equal(store.DATA_DIR, TMP);
});

test('load inicializa con el fallback y readJson lo recupera tras flush', () => {
  const data = store.load('ejemplo', { a: 1 });
  assert.deepEqual(data, { a: 1 });
  data.b = 2;
  store.flush('ejemplo');
  assert.deepEqual(store.readJson('ejemplo', {}), { a: 1, b: 2 });
});

test('readJson devuelve el fallback ante JSON inválido', () => {
  fs.writeFileSync(path.join(TMP, 'roto.json'), '{ esto no es json');
  assert.deepEqual(store.readJson('roto', { ok: true }), { ok: true });
});

test('writeJsonAtomic escribe de forma legible', () => {
  store.writeJsonAtomic('atomico', { x: [1, 2, 3] });
  const raw = fs.readFileSync(path.join(TMP, 'atomico.json'), 'utf8');
  assert.deepEqual(JSON.parse(raw), { x: [1, 2, 3] });
  // No debe quedar el archivo temporal.
  assert.equal(fs.existsSync(path.join(TMP, 'atomico.json.tmp')), false);
});

test('flushAll persiste todo lo cargado', () => {
  const d = store.load('multi', { n: 0 });
  d.n = 42;
  store.flushAll();
  assert.deepEqual(store.readJson('multi', {}), { n: 42 });
});

test.after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});
