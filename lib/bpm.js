const ytdlp = require('./ytdlp');
const logger = require('./logger');
const { settings } = require('../config');
const { SAMPLE_RATE } = require('./filters');

// Detección de BPM de una pista y caché por URL → ADR-014 Transiciones DJ.
// Método puro en JS (sin dependencias): envolvente de flujo espectral (FFT
// radix-2 propia) → autocorrelación → registro canónico [90, 180). El registro
// elimina la ambigüedad de octava (65 y 130 BPM se clasifican igual para cruzar).

// Ventana/análisis de la FFT y del salto de la envolvente (muestras 48 kHz).
const FRAME = 2048;
const HOP = 512;
// Rango de tempos buscado en la autocorrelación (antes de fijar el registro).
const BPM_MIN = 55;
const BPM_MAX = 200;
// Registro canónico: por debajo se duplica, por encima se divide.
const REGISTER_MIN = 90;
const REGISTER_MAX = 180;
// Correlación mínima para creer en el pico (si no, no hay BPM fiable).
const MIN_PEAK = 0.12;
// Entradas máximas en caché (urls analizadas).
const CACHE_MAX = 500;
// Análisis de BPM en paralelo como máximo (evita ráfagas de yt-dlp).
const MAX_CONCURRENT = 2;

// url -> number|null (null = no detectable/fallo; la clave ya no se reanaliza).
const results = new Map();
const pending = new Map();
let active = 0;
const waiters = [];

// --- FFT radix-2 in-place ---

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let j = 0; j < half; j++) {
        const ur = re[i + j];
        const ui = im[i + j];
        const xr = re[i + j + half];
        const xi = im[i + j + half];
        const vr = xr * cr - xi * ci;
        const vi = xr * ci + xi * cr;
        re[i + j] = ur + vr;
        im[i + j] = ui + vi;
        re[i + j + half] = ur - vr;
        im[i + j + half] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

// Normaliza el BPM al registro canónico [90, 180) (octavas equivalentes).
function snap(bpm) {
  let v = bpm;
  let guard = 0;
  while (v < REGISTER_MIN && guard++ < 6) v *= 2;
  guard = 0;
  while (v >= REGISTER_MAX && guard++ < 6) v /= 2;
  return v;
}

// Convierte la entrada a Float32 normalizado (-1..1). Acepta Buffer s16le,
// Int16Array o Float32Array (lo que generan los tests y pcmSnippet).
function toFloat(input) {
  if (input instanceof Float32Array) return input;
  if (input instanceof Int16Array) {
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) out[i] = input[i] / 32768;
    return out;
  }
  if (Buffer.isBuffer(input)) {
    const n = input.length >> 1;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = input.readInt16LE(i * 2) / 32768;
    return out;
  }
  return null;
}

// Detección pura: PCM mono → BPM (redondeado a 0,1) o null si no es fiable.
function detect(input, sampleRate = SAMPLE_RATE) {
  const samples = toFloat(input);
  if (!samples || samples.length < sampleRate * 2) return null;

  const frames = 1 + Math.floor((samples.length - FRAME) / HOP);
  if (frames < 16) return null;

  // Ventana de Hann cacheada por tamaño.
  if (!detect.win || detect.win.length !== FRAME) {
    detect.win = new Float64Array(FRAME);
    for (let i = 0; i < FRAME; i++) detect.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1));
  }
  const win = detect.win;

  // Envolvente de flujo espectral: suma de aumentos de magnitud entre frames.
  const re = new Float64Array(FRAME);
  const im = new Float64Array(FRAME);
  const prev = new Float64Array(FRAME / 2 + 1);
  const env = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    const off = f * HOP;
    for (let i = 0; i < FRAME; i++) {
      re[i] = samples[off + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    let flux = 0;
    for (let k = 1; k <= FRAME / 2; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      if (m > prev[k]) flux += m - prev[k];
      prev[k] = m;
    }
    env[f] = flux;
  }

  // Centrar la envolvente (la autocorrelación necesita media ~0).
  let mean = 0;
  for (let f = 0; f < frames; f++) mean += env[f];
  mean /= frames;
  let r0 = 0;
  for (let f = 0; f < frames; f++) {
    env[f] -= mean;
    r0 += env[f] * env[f];
  }
  r0 /= frames;
  if (!(r0 > 0)) return null; // silencio o envolvente plana

  // Autocorrelación normalizada en el rango de tempos buscado.
  const hopMs = (HOP / sampleRate) * 1000;
  const lagMin = Math.max(2, Math.floor(60000 / BPM_MAX / hopMs));
  const lagMax = Math.min(frames - 4, Math.ceil(60000 / BPM_MIN / hopMs));
  if (lagMax <= lagMin) return null;

  const r = new Float64Array(lagMax + 2);
  let best = -Infinity;
  let bestLag = -1;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const n = frames - lag;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += env[i] * env[i + lag];
    const v = sum / n / r0;
    r[lag] = v;
    if (v > best) {
      best = v;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || best < MIN_PEAK) return null;

  // Interpolación parabólica del pico (sube la precisión por debajo del paso
  // temporal de la envolvente) y fijación al registro canónico.
  const y1 = r[bestLag - 1];
  const y2 = r[bestLag];
  const y3 = r[bestLag + 1];
  const den = y1 - 2 * y2 + y3;
  const delta = den !== 0 ? Math.max(-1, Math.min(1, (0.5 * (y1 - y3)) / den)) : 0;
  const bpm = snap(60000 / ((bestLag + delta) * hopMs));
  if (!Number.isFinite(bpm) || bpm <= 0) return null;
  return Math.round(bpm * 10) / 10;
}

// --- Caché y análisis asíncrono ---

function remember(url, value) {
  results.set(url, value);
  if (results.size > CACHE_MAX) {
    const oldest = results.keys().next().value;
    results.delete(oldest);
  }
}

function slot() {
  if (active < MAX_CONCURRENT) {
    active++;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiters.push(resolve));
}

function release() {
  active--;
  const next = waiters.shift();
  if (next) next();
}

// BPM conocido de una url (null si aún no se analizó o no fue fiable).
function get(url) {
  return results.has(url) ? results.get(url) : null;
}

// Analiza la url en segundo plano si nadie lo hizo ya. Nunca rechaza.
function ensure(url) {
  if (!url) return Promise.resolve(null);
  if (results.has(url)) return Promise.resolve(results.get(url));
  if (pending.has(url)) return pending.get(url);
  const job = analyze(url).finally(() => pending.delete(url));
  pending.set(url, job);
  return job;
}

async function analyze(url) {
  await slot();
  try {
    const buf = await ytdlp.pcmSnippet(url, settings.bpmDetectSeconds);
    const bpm = detect(buf, SAMPLE_RATE);
    remember(url, bpm);
    if (!bpm) logger.debug(`BPM no detectable en ${url}`);
    return bpm;
  } catch (err) {
    remember(url, null);
    logger.debug(`Análisis de BPM falló: ${err.message}`);
    return null;
  } finally {
    release();
  }
}

// Fija un BPM conocido (prerelleno y tests).
function seed(url, bpm) {
  if (url) remember(url, bpm ?? null);
}

module.exports = { detect, snap, get, ensure, seed };
