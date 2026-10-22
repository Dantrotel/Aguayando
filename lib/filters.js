// Efectos y filtros de las transiciones DJ. Todo aquí es matemática pura
// (sin procesos ni estado de red): cadenas para FFmpeg y DSP en JS sobre PCM
// s16le 48 kHz estéreo → ADR-014 Transiciones DJ.

// Frecuencia de muestreo fija de todo el pipeline PCM.
const SAMPLE_RATE = 48000;
// Tamaño de una muestra estéreo de 16 bits (4 bytes).
const FRAME_BYTES = 4;
// Rango del cambio de tempo de la pista entrante (fuera de esto suena mal).
const TEMPO_MIN = 0.75;
const TEMPO_MAX = 1.33;
// atempo solo acepta 0.5..2 por instancia; fuera de ese rango se encadenan.
const ATEMPO_STAGE_MIN = 0.5;
const ATEMPO_STAGE_MAX = 2;

// Recorta un ratio de tempo al rango musical permitido.
function clampTempo(ratio, min = TEMPO_MIN, max = TEMPO_MAX) {
  if (!Number.isFinite(ratio) || ratio <= 0) return 1;
  return Math.min(Math.max(ratio, min), max);
}

// Cadena de filtros `atempo` de FFmpeg para un ratio (encadena si sale de 0.5..2).
// Ej.: 0.25 → "atempo=0.5,atempo=0.5"; 1.06667 → "atempo=1.06667".
function atempoChain(ratio) {
  const parts = [];
  let rest = clampTempo(ratio, 0.25, 4);
  while (rest < ATEMPO_STAGE_MIN) {
    parts.push(`atempo=${ATEMPO_STAGE_MIN}`);
    rest /= ATEMPO_STAGE_MIN;
  }
  while (rest > ATEMPO_STAGE_MAX) {
    parts.push(`atempo=${ATEMPO_STAGE_MAX}`);
    rest /= ATEMPO_STAGE_MAX;
  }
  parts.push(`atempo=${Number(rest.toFixed(5))}`);
  return parts.join(',');
}

// Ganancias de cruce de POTENCIA IGUAL para un progreso 0..1.
// cos²+sen² = 1: el nivel percibido se mantiene estable durante el cruce.
function equalPower(progress) {
  const p = Math.min(Math.max(progress, 0), 1);
  const angle = (p * Math.PI) / 2;
  return { a: Math.cos(angle), b: Math.sin(angle) };
}

// Ganancia lineal de 0..1 (para colas de eco y ramps de seguridad).
function linearGain(progress) {
  return Math.min(Math.max(progress, 0), 1);
}

// Coeficientes de un paso bajo biquad (RBJ cookbook) normalizados por a0.
function lowpassCoefs(sampleRate, cutoffHz, q = 0.7071) {
  const w0 = (2 * Math.PI * cutoffHz) / sampleRate;
  const cosw = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = (1 - cosw) / 2;
  const b1 = 1 - cosw;
  const b2 = b0;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw;
  const a2 = 1 - alpha;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

// Paso bajo estéreo con memoria (estado por canal). Se usa para separar la
// banda grave de cada pista en el cruce de graves (bass swap).
class LowpassStereo {
  constructor(sampleRate = SAMPLE_RATE, cutoffHz = 140, q = 0.7071) {
    this.co = lowpassCoefs(sampleRate, cutoffHz, q);
    this.x1 = [0, 0];
    this.x2 = [0, 0];
    this.y1 = [0, 0];
    this.y2 = [0, 0];
  }

  // Filtra una muestra estéreo [l, r] y devuelve la banda grave [l, r].
  process(l, r) {
    const { b0, b1, b2, a1, a2 } = this.co;
    const out = [0, 0];
    const chans = [l, r];
    for (let c = 0; c < 2; c++) {
      const x0 = chans[c];
      const y = b0 * x0 + b1 * this.x1[c] + b2 * this.x2[c] - a1 * this.y1[c] - a2 * this.y2[c];
      this.x2[c] = this.x1[c];
      this.x1[c] = x0;
      this.y2[c] = this.y1[c];
      this.y1[c] = y;
      out[c] = y;
    }
    return out;
  }
}

// Eco con retroalimentación (línea de retardo circular) para el estilo 'echo'.
// Se aplica SOLO durante la ventana del cruce: la cola muere con `wet` → 0.
class EchoTail {
  constructor({ sampleRate = SAMPLE_RATE, delayMs = 400, feedback = 0.4, wet = 0.35 } = {}) {
    const size = Math.max(2, Math.round((sampleRate * delayMs) / 1000));
    this.buf = [new Float32Array(size), new Float32Array(size)];
    this.size = size;
    this.pos = 0;
    this.feedback = feedback;
    this.wet = wet;
  }

  // Mezcla la muestra seca con su eco (retardo + realimentación).
  process(l, r, wetGain) {
    const i = this.pos;
    const dl = this.buf[0][i];
    const dr = this.buf[1][i];
    const wl = l + dl * this.feedback * wetGain;
    const wr = r + dr * this.feedback * wetGain;
    this.buf[0][i] = wl;
    this.buf[1][i] = wr;
    this.pos = (i + 1) % this.size;
    return [l + dl * wetGain * this.wet, r + dr * wetGain * this.wet];
  }
}

module.exports = {
  SAMPLE_RATE,
  FRAME_BYTES,
  clampTempo,
  atempoChain,
  equalPower,
  linearGain,
  lowpassCoefs,
  LowpassStereo,
  EchoTail,
};
