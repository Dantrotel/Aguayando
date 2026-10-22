const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const logger = require('./logger');
const filters = require('./filters');

const { SAMPLE_RATE, FRAME_BYTES, equalPower, linearGain, LowpassStereo, EchoTail, clampTempo, atempoChain } = filters;

// Transiciones DJ → ADR-014. Dos decisiones viven aquí:
//  1) `plan`/`shouldOpen`/`tempoPlan`: matemática PURA de cuándo y cómo cruzar.
//  2) `PcmMix`: el mezclador que solapa la pista saliente (sigue sonando sin
//     interrupción) con la entrante sobre PCM s16le 48k estéreo.
// La salida es un único stream que consume el AudioResource: por eso la
// entrega de A→B no tiene error de sincronía (nunca se reabre A).

// Frames por escritura (20 ms): el tamaño que consume discord.js por frame.
const CHUNK_FRAMES = 960;
// Búfer máximo por fuente: 2 s de PCM estéreo (evita guardar la canción entera).
const FIFO_CAP = SAMPLE_RATE * FRAME_BYTES * 2;
// Fracción del cruce en la que los graves cambian de pista (bass swap).
const BASS_CROSS = 0.4;
// Rampas de seguridad al morir una fuente a mitad del cruce (ms → frames).
const RECOVER_FRAMES = Math.round((SAMPLE_RATE * 80) / 1000);
// El eco entra en el primer 15 % y muere en el último 30 % del cruce.
const ECHO_IN = 0.15;
const ECHO_OUT = 0.3;
// Duración mínima de la entrante por encima del cruce (para no quedar sin audio).
const INCOMING_TAIL_MS = 5000;
// Margen mínimo tras abrir la entrante antes de programar el cruce.
const PLAN_MARGIN_MS = 2000;

// --- Decisiones puras ---

// Calcula el instante de apertura y de cruce de la pista ACTUAL.
// `seekMs` es por dónde va ahora; el cruce termina sobre su final.
function plan({ durationMs = 0, fadeMs = 6000, leadMs = 3000, seekMs = 0 } = {}) {
  if (!(durationMs > 0)) return { ok: false, reason: 'duración desconocida' };
  const remaining = durationMs - seekMs;
  if (remaining < fadeMs + leadMs + PLAN_MARGIN_MS) {
    return { ok: false, reason: 'pista demasiado corta para un cruce' };
  }
  return {
    ok: true,
    spawnInMs: remaining - fadeMs - leadMs,
    fadeInMs: remaining - fadeMs,
    fadeFrames: Math.round((fadeMs / 1000) * SAMPLE_RATE),
    fadeMs,
  };
}

// ¿Tiene sentido abrir la pista entrante ahora? (se llama al dispararse el timer)
function shouldOpen({
  enabled = true,
  djMode = false,
  loop = 'off',
  skipFlag = false,
  restart = null,
  hasMixer = false,
  current = null,
  next = null,
} = {}) {
  if (!enabled) return { ok: false, reason: 'transiciones desactivadas' };
  if (!djMode) return { ok: false, reason: 'solo en modo DJ' };
  if (!hasMixer) return { ok: false, reason: 'sin mezclador activo' };
  if (loop === 'track') return { ok: false, reason: 'la pista se repite' };
  if (skipFlag || restart) return { ok: false, reason: 'salto o reinicio pendiente' };
  if (!current || !next) return { ok: false, reason: 'no hay pista siguiente' };
  if (!next.duration) return { ok: false, reason: 'la siguiente no tiene duración' };
  return { ok: true };
}

// Ratio de atempo para EMPATAR la entrante con la saliente (la saliente es la
// referencia y suena sin tocar). Los BPM ya vienen en registro canónico.
function tempoPlan(bpmOut, bpmIn) {
  if (!bpmOut || !bpmIn) return { ok: false, ratio: 1, filter: null, reason: 'BPM desconocido' };
  const ratio = clampTempo(bpmOut / bpmIn);
  return { ok: true, ratio, filter: Math.abs(ratio - 1) < 0.01 ? null : atempoChain(ratio), reason: null };
}

// ¿Alcanza la entrante (con su tempo ya ajustado) para cubrir el cruce y sobrar?
function isEnoughAudio(durationMs, ratio = 1, fadeMs = 6000) {
  const dur = (durationMs || 0) / (ratio > 0 ? ratio : 1);
  return dur >= fadeMs + INCOMING_TAIL_MS;
}

// --- FIFO de muestras ---

// Cola circular simple de buffers con tope de memoria.
class Fifo {
  constructor(cap) {
    this.cap = cap;
    this.chunks = [];
    this.off = 0;
    this.len = 0;
  }

  push(buf) {
    this.chunks.push(buf);
    this.len += buf.length;
  }

  // Extrae exactamente n bytes (null si no hay suficientes).
  take(n) {
    if (this.len < n) return null;
    const parts = [];
    let need = n;
    while (need > 0) {
      const head = this.chunks[0];
      const avail = head.length - this.off;
      if (avail >= need) {
        parts.push(head.subarray(this.off, this.off + need));
        this.off += need;
        need = 0;
        if (this.off === head.length) {
          this.chunks.shift();
          this.off = 0;
        }
      } else {
        parts.push(head.subarray(this.off));
        this.chunks.shift();
        this.off = 0;
        need -= avail;
      }
    }
    this.len -= n;
    return parts.length === 1 ? parts[0] : Buffer.concat(parts, n);
  }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp16(v) {
  if (!Number.isFinite(v)) return 0;
  const r = Math.round(v);
  return r < -32768 ? -32768 : r > 32767 ? 32767 : r;
}

// --- Mezclador ---

// Emite:
//  - 'mixdone' ({ incoming })  → el cruce terminó: la entrante es la nueva actual.
//  - 'sourcegone' ({ source, reason }) → murió una fuente (la entrante aborta).
class PcmMix extends EventEmitter {
  constructor() {
    super();
    this.out = new PassThrough();
    this.sources = [];
    this.seq = 0;
    this.framesOut = 0;
    this.mixing = false;
    this.mixDone = false;
    this.mixAborted = false;
    this.fadeStartFrame = 0;
    this.fadeFrames = 1;
    this.incomingStartFrame = 0;
    this.effect = 'crossfade';
    this.recover = null;
    this.echo = null;
    this.closed = false;
    this.pumping = false;
    this.writePending = false;
    this.out.on('drain', () => {
      this.writePending = false;
      this._pump();
    });
    this.out.on('error', () => {});
  }

  // Instante (ms desde el inicio del recurso) en el que arrancó la entrante.
  get incomingStartMs() {
    return (this.incomingStartFrame / SAMPLE_RATE) * 1000;
  }

  incomingSource() {
    return this.sources.find((s) => s.isIncoming && !s.removed) ?? null;
  }

  // Procesos vivos de todas las fuentes (para queue.procs del reproductor).
  procs() {
    return this.sources.flatMap((s) => s.procs);
  }

  // Registra una fuente PCM. La primera es la saliente (activa ya); las
  // siguientes esperan en búfer (sin consumirse) hasta beginMix().
  addSource(stream, { procs = [], song = null, isIncoming = null } = {}) {
    const src = {
      id: ++this.seq,
      stream,
      song,
      procs,
      fifo: new Fifo(FIFO_CAP),
      isIncoming: isIncoming ?? this.sources.length > 0,
      active: this.sources.length === 0,
      ended: false,
      removed: false,
      lowpass: null,
    };
    this.sources.push(src);
    stream.on('readable', () => this._drain(src));
    stream.on('end', () => {
      if (src.removed) return;
      src.ended = true;
      this._drain(src);
    });
    stream.on('close', () => {
      if (src.removed || src.ended) return;
      src.ended = true;
      this._drain(src);
    });
    stream.on('error', (err) => this._fail(src, err));
    // Por si el stream terminó/destruyó antes de que pudiéramos oírlo.
    if (stream.readableEnded || stream.destroyed) src.ended = true;
    this._drain(src);
    return src;
  }

  // Empieza el cruce: la entrante pasa a consumirse con la curva elegida.
  beginMix({ fadeFrames, effect = 'crossfade' } = {}) {
    if (this.closed || this.mixing) return false;
    const outgoing = this.sources.find((s) => !s.isIncoming && !s.removed);
    const incoming = this.sources.find((s) => s.isIncoming && !s.removed);
    if (!outgoing || !incoming) return false;
    incoming.active = true;
    this.mixing = true;
    this.mixDone = false;
    this.mixAborted = false;
    this.fadeFrames = Math.max(1, Math.round(fadeFrames || 1));
    this.fadeStartFrame = this.framesOut;
    this.incomingStartFrame = this.framesOut;
    this.effect = effect;
    if (effect === 'bass') {
      outgoing.lowpass = new LowpassStereo(SAMPLE_RATE, 140, 0.7071);
      incoming.lowpass = new LowpassStereo(SAMPLE_RATE, 140, 0.7071);
    }
    if (effect === 'echo') this.echo = new EchoTail();
    this._pump();
    return true;
  }

  removeSource(src, reason = 'retirada') {
    this._retire(src, reason);
  }

  destroy() {
    if (this.closed) return;
    this.closed = true;
    for (const s of this.sources) {
      s.removed = true;
      s.active = false;
      for (const p of s.procs) {
        try {
          p.kill('SIGKILL');
        } catch {}
      }
    }
    this.sources = [];
    this.mixing = false;
    try {
      if (!this.out.writableEnded) this.out.end();
    } catch {}
  }

  // --- Internos ---

  _fail(src, err) {
    if (src.removed) return;
    logger.debug(`Fuente de audio perdida (${src.song?.title ?? 'pista'}): ${err.message}`);
    this._retire(src, 'error');
  }

  _retire(src, reason) {
    if (src.removed) return;
    src.removed = true;
    src.active = false;
    const at = this.sources.indexOf(src);
    if (at >= 0) this.sources.splice(at, 1);
    for (const p of src.procs) {
      try {
        p.kill('SIGKILL');
      } catch {}
    }

    const midMix = this.mixing;
    if (midMix && !this.mixDone && !src.isIncoming) {
      // La saliente se acabó antes de tiempo: el cambio se da por hecho y la
      // entrante completa su curva (llegará al 100 % en el final del cruce).
      this.mixDone = true;
      this.emit('mixdone', { incoming: this.incomingSource() });
    } else if (midMix && src.isIncoming) {
      // La entrante murió: se aborta el cruce y la saliente recupera el nivel.
      this.mixAborted = true;
      const outgoing = this.sources.find((s) => !s.isIncoming && !s.removed);
      if (outgoing) {
        const p = clamp01((this.framesOut - this.fadeStartFrame) / this.fadeFrames);
        const eq = equalPower(p);
        const eqb = equalPower(clamp01(p / BASS_CROSS));
        this.recover = { id: outgoing.id, fromHi: eq.a, fromLo: eqb.a, start: this.framesOut, frames: RECOVER_FRAMES };
      }
    }
    this.emit('sourcegone', { source: src, reason });

    if (this.sources.length === 0) {
      try {
        if (!this.out.writableEnded) this.out.end();
      } catch {}
    }
    this._pump();
  }

  // Cierra el cruce cuando la envolvente llega a su final.
  _settleMix() {
    if (!this.mixing) return;
    if (this.framesOut - this.fadeStartFrame < this.fadeFrames) return;
    this.mixing = false;
    this.recover = null;
    this.echo = null;
    const outgoing = this.sources.find((s) => !s.isIncoming && !s.removed);
    const incoming = this.incomingSource();
    // Con el cruce abortado la saliente sigue sonando: no se retira.
    if (outgoing && !this.mixAborted) this._retire(outgoing, 'cierre-del-cruce');
    // El cambio se da por hecho aquí: al emitir, la saliente ya está fuera y
    // `procs()` solo devuelve procesos vivos (los de la entrante).
    if (!this.mixDone && !this.mixAborted) {
      this.mixDone = true;
      this.emit('mixdone', { incoming });
    }
    // La entrante consolidada deja de ser "entrante" (será la saliente de la próxima).
    for (const s of this.sources) s.isIncoming = false;
  }

  _drain(src) {
    if (this.closed || src.removed) return;
    // `read()` sin tamaño: `read(n)` devuelve null si hay menos de n bytes
    // disponibles y el stream no ha terminado (dejaría el fifo sin reponer).
    while (src.fifo.len < src.fifo.cap) {
      let chunk = null;
      try {
        chunk = src.stream.read();
      } catch {
        break;
      }
      if (!chunk) break;
      src.fifo.push(chunk);
    }
    this._pump();
  }

  _recoverGain(field) {
    const r = this.recover;
    const t = linearGain((this.framesOut - r.start) / r.frames);
    const from = field === 'lo' ? r.fromLo : r.fromHi;
    return from + (1 - from) * t;
  }

  // Efectúa una pasada de mezcla y escribe en `out` respetando backpressure.
  _pump() {
    if (this.pumping || this.closed || this.writePending) return;
    this.pumping = true;
    try {
      for (;;) {
        this._settleMix();
        if (this.closed) break;
        // Fuentes agotadas (stream final + búfer vacío) se retiran.
        for (const s of [...this.sources]) {
          if (s.ended && s.fifo.len === 0) this._retire(s, 'agotada');
          if (this.closed) break;
        }
        if (this.closed) break;
        const act = this.sources.filter((s) => s.active);
        if (act.length === 0) break;
        // Esperar a que TODAS las activas tengan audio (mantiene la sincronía).
        if (act.some((s) => s.fifo.len < FRAME_BYTES)) break;
        let frames = CHUNK_FRAMES;
        for (const s of act) frames = Math.min(frames, Math.floor(s.fifo.len / FRAME_BYTES));
        if (frames <= 0) break;
        const bufs = act.map((s) => s.fifo.take(frames * FRAME_BYTES));
        const buf = this._render(act, bufs, frames);
        this.framesOut += frames;
        if (!this.out.write(buf)) {
          this.writePending = true;
          break;
        }
        for (const s of act) {
          if (!s.removed && s.fifo.len < s.fifo.cap) this._drain(s);
        }
      }
    } finally {
      this.pumping = false;
    }
  }

  // Suma las fuentes activas aplicando envolventes, graves y eco.
  _render(act, bufs, frames) {
    const out = Buffer.allocUnsafe(frames * FRAME_BYTES);
    const mixing = this.mixing;
    const base = this.framesOut;
    const n = act.length;
    const effect = this.effect;
    const echo = mixing && effect === 'echo' ? this.echo : null;

    for (let f = 0; f < frames; f++) {
      let p = 0;
      let pb = 0;
      if (mixing) {
        p = clamp01((base + f - this.fadeStartFrame) / this.fadeFrames);
        pb = clamp01(p / BASS_CROSS);
      }
      let sl = 0;
      let sr = 0;
      for (let i = 0; i < n; i++) {
        const s = act[i];
        const o = f * FRAME_BYTES;
        const l = bufs[i].readInt16LE(o);
        const r = bufs[i].readInt16LE(o + 2);
        if (!mixing) {
          sl += l;
          sr += r;
          continue;
        }
        const eq = equalPower(p);
        let gHi = s.isIncoming ? eq.b : eq.a;
        let gLo = gHi;
        if (effect === 'bass' && s.lowpass) {
          const eqb = equalPower(pb);
          gLo = s.isIncoming ? eqb.b : eqb.a;
        }
        if (this.recover && this.recover.id === s.id) {
          gHi = this._recoverGain('hi');
          gLo = this._recoverGain('lo');
        }
        if (effect === 'bass' && s.lowpass) {
          const low = s.lowpass.process(l, r);
          sl += (l - low[0]) * gHi + low[0] * gLo;
          sr += (r - low[1]) * gHi + low[1] * gLo;
        } else {
          sl += l * gHi;
          sr += r * gHi;
        }
      }
      if (echo) {
        const wet = Math.min(linearGain(p / ECHO_IN), linearGain((1 - p) / ECHO_OUT));
        const e = echo.process(sl, sr, wet);
        sl = e[0];
        sr = e[1];
      }
      out.writeInt16LE(clamp16(sl), f * FRAME_BYTES);
      out.writeInt16LE(clamp16(sr), f * FRAME_BYTES + 2);
    }
    return out;
  }
}

module.exports = { PcmMix, plan, shouldOpen, tempoPlan, isEnoughAudio };
