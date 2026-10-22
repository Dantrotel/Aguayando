const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const logger = require('./lib/logger');

// Archivo de candado para evitar instancias duplicadas del bot.
const LOCK_FILE = path.join(__dirname, '.bot.lock');

// Ajustes configurables por variables de entorno (con valores por defecto seguros).
const settings = {
  // Máximo de canciones en espera por servidor (sin contar la actual).
  maxQueueSize: Number.parseInt(process.env.MAX_QUEUE_SIZE, 10) || 100,
  // Duración máxima por canción en segundos (0 = sin límite).
  maxSongDuration: Number.parseInt(process.env.MAX_SONG_DURATION, 10) || 0,
  // Cooldown entre /play por usuario (ms).
  playCooldownMs: Number.parseInt(process.env.PLAY_COOLDOWN_MS, 10) || 3000,
  // Precarga de la siguiente pista (evita el silencio entre canciones).
  prefetch: String(process.env.PREFETCH ?? 'true').toLowerCase() !== 'false',
  // Ruta a un archivo de cookies para yt-dlp (opcional).
  ytdlpCookies: process.env.YTDLP_COOKIES || null,
  // Proxy para yt-dlp (opcional, p. ej. socks5://127.0.0.1:1080).
  ytdlpProxy: process.env.YTDLP_PROXY || null,
  // Directorio de datos persistentes (relativo al proyecto o absoluto).
  dataDir: process.env.DATA_DIR || '.data',
  // Reanudar la reproducción al arrancar (si hay gente en el canal).
  autoResume: String(process.env.AUTO_RESUME ?? 'true').toLowerCase() !== 'false',
  // Antigüedad máxima (horas) para reanudar una cola guardada.
  resumeMaxAgeH: Number.parseInt(process.env.RESUME_MAX_AGE_H, 10) || 24,
  // Transiciones DJ (cruce solapado con emparejamiento de BPM) en el modo DJ.
  transitions: String(process.env.TRANSITIONS ?? 'true').toLowerCase() !== 'false',
  // Duración del cruce (ms): la entrada empieza a aparecer antes del final de la salida.
  transitionFadeMs: Math.min(Math.max(Number.parseInt(process.env.TRANSITION_FADE_MS, 10) || 6000, 1000), 15000),
  // Antelación (ms) con la que se abre la pista entrante para tener búfer antes del cruce.
  transitionLeadMs: Math.min(Math.max(Number.parseInt(process.env.TRANSITION_LEAD_MS, 10) || 3000, 500), 10000),
  // Estilo del cruce: 'auto' (rotación por pista) o fijo: 'crossfade' | 'bass' | 'echo'.
  transitionStyle: ['auto', 'crossfade', 'bass', 'echo'].includes(process.env.TRANSITION_STYLE)
    ? process.env.TRANSITION_STYLE
    : 'auto',
  // Segundos de audio que se analizan para detectar el BPM (primeros segundos de la pista).
  bpmDetectSeconds: Math.min(Math.max(Number.parseInt(process.env.BPM_DETECT_SECONDS, 10) || 15, 5), 30),
};

// Valida que estén las variables de entorno imprescindibles.
function validateConfig() {
  const missing = [];
  if (!process.env.DISCORD_TOKEN) missing.push('DISCORD_TOKEN');
  if (!process.env.CLIENT_ID) missing.push('CLIENT_ID');
  if (missing.length > 0) {
    logger.error(`❌ Faltan variables de entorno: ${missing.join(', ')}. Revisa tu archivo .env`);
    process.exit(1);
  }
}

// Verifica que los binarios externos estén disponibles en el PATH.
function validateBinaries() {
  for (const bin of ['yt-dlp', 'ffmpeg']) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
    } catch {
      try {
        execFileSync(bin, ['--version'], { stdio: 'ignore' });
      } catch {
        logger.warn(`⚠️ No se encontró "${bin}" en el PATH. La reproducción podría fallar.`);
      }
    }
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

// Evita que dos copias del bot corran a la vez con el mismo token (causa de
// errores "Unknown interaction" 10062).
function acquireLock() {
  if (fs.existsSync(LOCK_FILE)) {
    const pid = parseInt(fs.readFileSync(LOCK_FILE, 'utf8').trim(), 10);
    if (pid && isProcessAlive(pid)) {
      logger.error(`❌ Ya hay otra instancia del bot corriendo (PID ${pid}). Ciérrala antes de iniciar otra.`);
      process.exit(1);
    }
    logger.warn('⚠️ Se encontró un candado obsoleto; se reemplazará.');
  }
  fs.writeFileSync(LOCK_FILE, String(process.pid));
}

function releaseLock() {
  try {
    if (fs.existsSync(LOCK_FILE) && fs.readFileSync(LOCK_FILE, 'utf8').trim() === String(process.pid)) {
      fs.unlinkSync(LOCK_FILE);
    }
  } catch {}
}

module.exports = { validateConfig, validateBinaries, acquireLock, releaseLock, settings };
