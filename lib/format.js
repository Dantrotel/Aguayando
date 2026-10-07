// Convierte segundos a texto "m:ss" o "h:mm:ss".
function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// Formatea una canción para mostrarla (opcionalmente con duración).
function formatSong(song, index) {
  const prefix = Number.isInteger(index) ? `${index + 1}. ` : '';
  const dur = formatDuration(song.duration);
  return dur ? `${prefix}${song.title} [${dur}]` : `${prefix}${song.title}`;
}

module.exports = { formatDuration, formatSong };
