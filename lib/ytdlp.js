const { spawn, execFile } = require('child_process');
const { createAudioResource, StreamType } = require('@discordjs/voice');
const logger = require('./logger');
const { settings } = require('../config');

// Argumentos comunes de yt-dlp (cookies/proxy opcionales).
function baseArgs() {
  const args = [];
  if (settings.ytdlpCookies) args.push('--cookies', settings.ytdlpCookies);
  if (settings.ytdlpProxy) args.push('--proxy', settings.ytdlpProxy);
  return args;
}

// Detecta si el texto es una URL directa (en vez de una búsqueda).
function isUrl(text) {
  return /^https?:\/\//i.test(String(text).trim());
}

// Detecta si una URL apunta a una playlist.
function isPlaylistUrl(text) {
  return isUrl(text) && /[?&]list=/.test(String(text));
}

// Ejecuta yt-dlp y resuelve con su stdout (o rechaza con el error).
function runYtDlp(args, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    execFile('yt-dlp', [...baseArgs(), ...args], { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err && !stdout) return reject(err);
      resolve(stdout);
    });
  });
}

// Convierte una línea "título\tdur\turl[\tcarátula]" en un objeto canción.
function parseSongLine(line) {
  const [title, durationRaw, url, thumbnail] = line.split('\t');
  if (!url) return null;
  const duration = Number.parseInt(durationRaw, 10);
  return {
    title: title || 'Desconocido',
    url,
    duration: Number.isFinite(duration) ? duration : null,
    thumbnail: thumbnail || null,
  };
}

// Formato de una línea de metadatos: título, duración, URL y carátula.
const SONG_PRINT = '%(title)s\t%(duration)s\t%(webpage_url)s\t%(thumbnail)s';

// Resuelve una consulta (URL o nombre) a los datos de una canción, con UNA sola
// llamada a yt-dlp: busca en YouTube si no es URL, o extrae la metadata si lo es.
// Devuelve { title, url, duration, thumbnail } o null si no hay resultados.
async function resolve(query) {
  const target = isUrl(query) ? query.trim() : `ytsearch1:${query}`;
  const stdout = await runYtDlp(['--no-playlist', '--skip-download', '--print', SONG_PRINT, target]).catch(() => '');

  const line = stdout
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean);
  return line ? parseSongLine(line) : null;
}

// Busca en YouTube y devuelve hasta `limit` resultados (selector de /play).
async function search(query, limit = 5) {
  const stdout = await runYtDlp([
    '--no-playlist',
    '--skip-download',
    '--print',
    SONG_PRINT,
    `ytsearch${limit}:${query}`,
  ]).catch(() => '');

  return stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map(parseSongLine)
    .filter((song) => song && song.url);
}

// Versión instalada de yt-dlp (para /status); null si no se pudo ejecutar.
function version() {
  return new Promise((resolve) => {
    execFile('yt-dlp', ['--version'], { timeout: 5000 }, (err, stdout) => {
      resolve(err ? null : (stdout || '').trim() || null);
    });
  });
}

// Resuelve una playlist a una lista de canciones (sin descargar).
async function resolvePlaylist(url) {
  const stdout = await runYtDlp([
    '--flat-playlist',
    '--skip-download',
    '--print',
    '%(title)s\t%(duration)s\t%(url)s',
    url,
  ]).catch(() => '');

  return stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map(parseSongLine)
    .filter((song) => song && song.url);
}

// Extrae el ID de vídeo de una URL de YouTube (o null).
function videoId(url) {
  const s = String(url);
  const m = s.match(/(?:v=|\/shorts\/|youtu\.be\/|\/embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

// Obtiene canciones relacionadas (mix de YouTube) a partir de una URL de vídeo.
// `limit` limita el número devuelto. Excluye el propio vídeo de origen.
async function resolveRelated(url, limit = 10) {
  const id = videoId(url);
  if (!id) return [];
  const mixUrl = `https://www.youtube.com/watch?v=${id}&list=RD${id}`;
  const stdout = await runYtDlp([
    '--flat-playlist',
    '--skip-download',
    '--print',
    '%(title)s\t%(duration)s\t%(url)s',
    mixUrl,
  ]).catch(() => '');

  const songs = stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map(parseSongLine)
    .filter((song) => song && song.url);

  // Quitar el vídeo de origen (suele ser el primero de la mix).
  return songs.filter((s) => !String(s.url).includes(id)).slice(0, limit);
}

// Sugerencias de búsqueda para el autocompletado de /play (API de YouTube, rápida).
async function autocomplete(query) {
  if (!query || query.length < 2) return [];
  try {
    const res = await fetch(
      `https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&q=${encodeURIComponent(query)}`,
      { signal: AbortSignal.timeout(2000) },
    );
    if (!res.ok) return [];
    const text = await res.text();
    // Respuesta envuelta en JSONP: window.google.ac.h([...])
    const start = text.indexOf('(');
    const end = text.lastIndexOf(')');
    const json = JSON.parse(text.slice(start + 1, end));
    const suggestions = json[1] || [];
    return suggestions
      .map((s) => s[0])
      .filter(Boolean)
      .slice(0, 25);
  } catch {
    return [];
  }
}

// Devuelve los primeros bytes del stream sin consumirlos (los reinserta).
// Resuelve null si el stream termina vacío y rechaza si tarda demasiado.
function peekHeader(stream, size = 4, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      stream.off('readable', onReadable);
      stream.off('end', onEnd);
      stream.off('close', onEnd);
      stream.off('error', onError);
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onEnd = () => {
      cleanup();
      resolve(null);
    };
    const onReadable = () => {
      const chunk = stream.read();
      if (!chunk) return;
      cleanup();
      stream.unshift(chunk);
      resolve(chunk.subarray(0, size));
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Tiempo de espera agotado esperando audio de yt-dlp'));
    }, timeoutMs);
    stream.on('readable', onReadable);
    stream.on('end', onEnd);
    stream.on('close', onEnd);
    stream.on('error', onError);
  });
}

// Lanza yt-dlp y devuelve el proceso; su stdout es el audio.
function spawnYtDlp(url) {
  const proc = spawn('yt-dlp', ['-o', '-', '-f', 'bestaudio', '--no-playlist', ...baseArgs(), url], {
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  // Sin estos listeners, un EPIPE al cerrarse el pipe tumba el proceso.
  proc.stdout.on('error', () => {});
  proc.on('error', (err) => logger.error('Error al lanzar yt-dlp:', err.message));
  return proc;
}

// Intenta abrir el stream de audio una vez. Devuelve null si yt-dlp no entregó
// audio (p. ej. HTTP 403 intermitente de YouTube al descargar la URL firmada).
async function tryOpenStream(url) {
  const proc = spawnYtDlp(url);
  const stream = proc.stdout;

  // Detecta el contenedor por su firma (magic bytes), de forma determinista.
  let header;
  try {
    header = await peekHeader(stream, 4);
  } catch (err) {
    try {
      proc.kill('SIGKILL');
    } catch {}
    throw err;
  }
  if (!header || header.length < 4) {
    try {
      proc.kill('SIGKILL');
    } catch {}
    return null;
  }
  let type;
  if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) {
    type = StreamType.WebmOpus; // 1a45dfa3: EBML (webm)
  } else if (header.toString('latin1', 0, 4) === 'OggS') {
    type = StreamType.OggOpus;
  }
  return { proc, stream, type };
}

// Construye los argumentos de FFmpeg (función pura, testeable).
// `filter` permite encadenar una cadena de filtros adicional (p. ej. atempo
// de la pista entrante en una transición) antes que el volumen.
function ffmpegArgs(volume = 1, seekMs = 0, filter = null) {
  const args = [];
  // El seek va antes de -i (input seek: más rápido y preciso).
  if (seekMs > 0) args.push('-ss', (seekMs / 1000).toFixed(3));
  args.push('-i', 'pipe:0', '-loglevel', 'error');
  const chain = [];
  if (filter) chain.push(filter);
  if (volume !== 1) chain.push(`volume=${volume}`);
  if (chain.length > 0) args.push('-af', chain.join(','));
  args.push('-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1');
  return args;
}

// Crea un proceso FFmpeg que transcodifica a PCM s16le 48k estéreo, opcionalmente
// aplicando ganancia y/o un salto (`-ss`). Sin -analyzeduration 0 (causaba
// "Invalid data found" intermitente).
function buildFfmpeg(volume, seekMs = 0) {
  const ffmpeg = spawn('ffmpeg', ffmpegArgs(volume, seekMs), { stdio: ['pipe', 'pipe', 'ignore'] });
  ffmpeg.stdin.on('error', () => {});
  ffmpeg.stdout.on('error', () => {});
  ffmpeg.on('error', (err) => logger.error('Error al lanzar ffmpeg:', err.message));
  return ffmpeg;
}

// Abre el stream de audio (con reintentos para el 403 transitorio de YouTube).
// Devuelve { proc, stream, type }.
async function openStream(url, attempts = 3) {
  let opened = null;
  for (let i = 1; i <= attempts; i++) {
    opened = await tryOpenStream(url);
    if (opened) break;
    logger.warn(`yt-dlp no devolvió audio (intento ${i}/${attempts}), reintentando...`);
  }
  if (!opened) {
    throw new Error('yt-dlp no devolvió audio tras varios intentos (video no disponible o bloqueo de YouTube)');
  }
  return opened;
}

// Convierte un stream abierto en un AudioResource (aplicando volumen y seek si procede).
function resourceFromOpened({ proc, stream, type }, { volume = 1, seekMs = 0 } = {}) {
  // Camino rápido: Opus directo, sin FFmpeg, solo si no hay que aplicar
  // volumen ni saltar a una posición.
  if (type && volume === 1 && seekMs === 0) {
    const resource = createAudioResource(stream, { inputType: type });
    return { resource, procs: [proc] };
  }

  // FFmpeg a PCM (con ganancia y/o seek si procede).
  const ffmpeg = buildFfmpeg(volume, seekMs);
  stream.pipe(ffmpeg.stdin);

  const resource = createAudioResource(ffmpeg.stdout, { inputType: StreamType.Raw });
  return { resource, procs: [proc, ffmpeg] };
}

// Construye el AudioResource para una canción.
async function buildResource(url, { attempts = 3, volume = 1, seekMs = 0 } = {}) {
  const opened = await openStream(url, attempts);
  return resourceFromOpened(opened, { volume, seekMs });
}

// Convierte un stream abierto en PCM s16le 48k estéreo DENTRO de un proceso
// FFmpeg, sin crear el AudioResource: el consumidor (mezclador de transiciones)
// decide cuándo y cómo usar las muestras. Devuelve { proc, stream, procs }.
function pcmFromOpened({ proc, stream }, { volume = 1, seekMs = 0, filter = null } = {}) {
  const ffmpeg = spawn('ffmpeg', ffmpegArgs(volume, seekMs, filter), { stdio: ['pipe', 'pipe', 'ignore'] });
  ffmpeg.stdin.on('error', () => {});
  ffmpeg.stdout.on('error', () => {});
  ffmpeg.on('error', (err) => {
    logger.error('Error al lanzar ffmpeg (PCM):', err.message);
    // Sin esto, un ffmpeg imposible dejaría el pipeline colgado sin fin de pista.
    try {
      stream.destroy(err);
    } catch {}
    try {
      ffmpeg.stdout.destroy(err);
    } catch {}
  });
  stream.pipe(ffmpeg.stdin);
  return { proc: ffmpeg, stream: ffmpeg.stdout, procs: [proc, ffmpeg] };
}

// Cierra un stream abierto que finalmente no se usará.
function closeOpened(opened) {
  if (!opened) return;
  try {
    opened.proc.kill('SIGKILL');
  } catch {}
}

// Descarga y decodifica los primeros `seconds` segundos de una pista a PCM
// mono 48 kHz s16le (para detectar el BPM). Reintenta ante el 403 transitorio.
async function pcmSnippet(url, seconds = 15, attempts = 2) {
  let lastErr = null;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await tryPcmSnippet(url, seconds);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

// Una pasada de pcmSnippet. Devuelve un Buffer s16le mono 48k.
function tryPcmSnippet(url, seconds) {
  return new Promise((resolve, reject) => {
    const procs = [];
    const chunks = [];
    const maxBytes = Math.ceil(seconds * 48000) * 2; // mono s16 = 2 bytes/muestra
    let total = 0;
    let settled = false;

    const done = (err, buf) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const p of procs) {
        try {
          p.kill('SIGKILL');
        } catch {}
      }
      if (err) reject(err);
      else resolve(buf);
    };

    const timer = setTimeout(
      () => done(new Error('Tiempo de espera agotado al analizar la pista')),
      (seconds + 30) * 1000,
    );

    let ytp;
    let ff;
    try {
      ytp = spawnYtDlp(url);
      ff = spawn(
        'ffmpeg',
        [
          '-i',
          'pipe:0',
          '-t',
          String(seconds),
          '-f',
          's16le',
          '-ar',
          '48000',
          '-ac',
          '1',
          '-loglevel',
          'error',
          'pipe:1',
        ],
        {
          stdio: ['pipe', 'pipe', 'ignore'],
        },
      );
    } catch (err) {
      done(err);
      return;
    }
    procs.push(ytp, ff);

    ff.stdout.on('error', () => {});
    ff.stdin.on('error', () => {}); // EPIPE si ffmpeg muere antes que yt-dlp
    ytp.stdout.on('error', () => {});
    ff.on('error', (err) => done(err));
    ytp.on('error', (err) => done(err));

    ytp.stdout.pipe(ff.stdin);

    ff.stdout.on('data', (chunk) => {
      chunks.push(chunk);
      total += chunk.length;
      if (total >= maxBytes) done(null, Buffer.concat(chunks).subarray(0, maxBytes));
    });
    // Canción más corta que la ventana: sirve si hay al menos 2 s de audio.
    ff.stdout.on('end', () => {
      const buf = Buffer.concat(chunks);
      if (buf.length >= 2 * 48000 * 2) done(null, buf);
      else done(new Error('La pista no produjo audio suficiente para analizar'));
    });
  });
}

module.exports = {
  isUrl,
  isPlaylistUrl,
  resolve,
  search,
  version,
  resolvePlaylist,
  resolveRelated,
  videoId,
  autocomplete,
  openStream,
  resourceFromOpened,
  pcmFromOpened,
  pcmSnippet,
  buildResource,
  closeOpened,
  ffmpegArgs,
};
