const { test } = require('node:test');
const assert = require('node:assert/strict');
const filters = require('../lib/filters');

// --- Cadena de atempo (FFmpeg) ---

test('clampTempo recorta al rango musical e ignora basura', () => {
  assert.equal(filters.clampTempo(1.05), 1.05);
  assert.equal(filters.clampTempo(2), 1.33);
  assert.equal(filters.clampTempo(0.1), 0.75);
  assert.equal(filters.clampTempo(NaN), 1);
  assert.equal(filters.clampTempo(-3), 1);
});

test('atempoChain usa una sola instancia dentro de 0.5..2', () => {
  assert.equal(filters.atempoChain(1), 'atempo=1');
  assert.equal(filters.atempoChain(1.06667), 'atempo=1.06667');
  assert.equal(filters.atempoChain(0.5), 'atempo=0.5');
  assert.equal(filters.atempoChain(2), 'atempo=2');
});

test('atempoChain encadena atempo fuera de 0.5..2', () => {
  assert.equal(filters.atempoChain(0.25), 'atempo=0.5,atempo=0.5');
  assert.equal(filters.atempoChain(4), 'atempo=2,atempo=2');
});

// --- Curvas de cruce ---

test('equalPower mantiene la potencia constante (cos²+sen²=1)', () => {
  for (const p of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    const { a, b } = filters.equalPower(p);
    assert.ok(Math.abs(a * a + b * b - 1) < 1e-9, `potencia en p=${p}`);
  }
  assert.deepEqual(filters.equalPower(0), { a: 1, b: 0 });
  assert.equal(filters.equalPower(1).b, 1);
  assert.ok(Math.abs(filters.equalPower(1).a) < 1e-12, 'al final la salida queda muda');
  // Progreso fuera de rango: se acota.
  assert.equal(filters.equalPower(-1).a, 1);
  assert.equal(filters.equalPower(5).b, 1);
});

test('linearGain acota 0..1', () => {
  assert.equal(filters.linearGain(-0.5), 0);
  assert.equal(filters.linearGain(0.4), 0.4);
  assert.equal(filters.linearGain(9), 1);
});

// --- Biquad y eco (DSP del cruce de graves y el estilo echo) ---

test('LowpassStereo deja pasar los graves y atenúa los agudos', () => {
  const sr = 48000;
  const rmsAt = (freq) => {
    const lp = new filters.LowpassStereo(sr, 140, 0.7071);
    let sum = 0;
    for (let i = 0; i < sr; i++) {
      const x = Math.sin((2 * Math.PI * freq * i) / sr);
      const lo = lp.process(x, x)[0];
      if (i > sr / 10) sum += lo * lo; // descartar el régimen transitorio
    }
    return Math.sqrt(sum / (sr - sr / 10));
  };
  const low = rmsAt(50);
  const high = rmsAt(5000);
  assert.ok(low > 0.6, `50 Hz debe pasar (rms ${low.toFixed(3)})`);
  assert.ok(high < 0.1, `5 kHz debe atenuarse (rms ${high.toFixed(3)})`);
});

test('EchoTail repite la señal tras el retardo y realimenta', () => {
  const delaySamples = 480; // 10 ms a 48 kHz
  const echo = new filters.EchoTail({ sampleRate: 48000, delayMs: 10, feedback: 0.5, wet: 1 });
  // Impulso seco al principio.
  assert.equal(echo.process(1, 1, 1)[0], 1);
  // Nada durante la ventana de retardo.
  for (let i = 1; i < delaySamples; i++) assert.equal(echo.process(0, 0, 1)[0], 0);
  // A los 480 samples aparece el eco…
  assert.equal(echo.process(0, 0, 1)[0], 1);
  // …y una vuelta más tarde, su realimentación (x0.5).
  for (let i = 0; i < delaySamples - 1; i++) echo.process(0, 0, 1);
  assert.ok(Math.abs(echo.process(0, 0, 1)[0] - 0.5) < 1e-6);
});
