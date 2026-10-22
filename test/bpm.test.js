const { test } = require('node:test');
const assert = require('node:assert/strict');
const bpm = require('../lib/bpm');

// Pista de clics sintética (s16le mono 48k): un golpe de 1 kHz con caída
// exponencial cada `bpmValue` pulsos. Sirve para validar el detector sin red.
function clickTrack(bpmValue, seconds = 15, sr = 48000) {
  const total = sr * seconds;
  const buf = Buffer.alloc(total * 2);
  const period = (60 / bpmValue) * sr;
  for (let pos = 0; pos < total; pos += period) {
    const start = Math.round(pos);
    for (let i = 0; i < 600 && start + i < total; i++) {
      const v = Math.round(20000 * Math.exp(-i / 60) * Math.sin((2 * Math.PI * 1200 * i) / sr));
      buf.writeInt16LE(v, (start + i) * 2);
    }
  }
  return buf;
}

test('detecta 128 BPM en una pista de clics', () => {
  const value = bpm.detect(clickTrack(128), 48000);
  assert.ok(value !== null, 'debe detectar BPM');
  assert.ok(Math.abs(value - 128) <= 2, `esperaba ~128, salió ${value}`);
});

test('detecta 96 y 170 BPM (registro ya canónico)', () => {
  const v96 = bpm.detect(clickTrack(96), 48000);
  assert.ok(Math.abs(v96 - 96) <= 2, `esperaba ~96, salió ${v96}`);
  const v170 = bpm.detect(clickTrack(170), 48000);
  assert.ok(Math.abs(v170 - 170) <= 3, `esperaba ~170, salió ${v170}`);
});

test('fija al registro canónico: 65 BPM se clasifica como 130', () => {
  const value = bpm.detect(clickTrack(65), 48000);
  assert.ok(value !== null, 'debe detectar BPM');
  assert.ok(Math.abs(value - 130) <= 3, `esperaba ~130 (octava de 65), salió ${value}`);
});

test('snap convierte al registro [90, 180)', () => {
  assert.equal(bpm.snap(45), 90);
  assert.equal(bpm.snap(65), 130);
  assert.equal(bpm.snap(120), 120);
  assert.equal(bpm.snap(179.9), 179.9);
  assert.equal(bpm.snap(180), 90);
  assert.equal(bpm.snap(200), 100);
});

test('el silencio y el audio corto no dan BPM', () => {
  assert.equal(bpm.detect(Buffer.alloc(48000 * 3 * 2), 48000), null, 'silencio → null');
  assert.equal(bpm.detect(Buffer.alloc(48000), 48000), null, 'menos de 2 s → null');
});

test('seed/get rellenan la caché y ensure no reanaliza', async () => {
  bpm.seed('https://youtu.be/cache1', 120);
  assert.equal(bpm.get('https://youtu.be/cache1'), 120);
  assert.equal(await bpm.ensure('https://youtu.be/cache1'), 120, 'sale de la caché');
  assert.equal(bpm.get('https://youtu.be/nadie'), null, 'sin análisis → null');
});

test('ensure analiza con ytdlp.pcmSnippet (doble) y cachea el resultado', async () => {
  const ytdlp = require('../lib/ytdlp');
  const orig = ytdlp.pcmSnippet;
  let calls = 0;
  ytdlp.pcmSnippet = async () => {
    calls++;
    return clickTrack(110);
  };
  try {
    const value = await bpm.ensure('https://youtu.be/analiza');
    assert.ok(Math.abs(value - 110) <= 2, `esperaba ~110, salió ${value}`);
    assert.equal(calls, 1);
    await bpm.ensure('https://youtu.be/analiza');
    assert.equal(calls, 1, 'la caché evita un segundo análisis');
  } finally {
    ytdlp.pcmSnippet = orig;
  }
});

test('un fallo de análisis queda cacheado como null (sin reintentos)', async () => {
  const ytdlp = require('../lib/ytdlp');
  const orig = ytdlp.pcmSnippet;
  let calls = 0;
  ytdlp.pcmSnippet = async () => {
    calls++;
    throw new Error('HTTP 403');
  };
  try {
    assert.equal(await bpm.ensure('https://youtu.be/rota'), null);
    assert.equal(await bpm.ensure('https://youtu.be/rota'), null);
    assert.equal(calls, 1, 'no reintenta una url que ya falló');
  } finally {
    ytdlp.pcmSnippet = orig;
  }
});
