const library = require('./library');

// Curación de la sesión DJ: decide qué canciones entra en el bloque siguiente.
// Lógica pura (sin red ni reproductor): el descubrimiento con yt-dlp y el
// encolado los orquesta `djFill()` en lib/player.js → ADR-013 Modo DJ.

// Pistas por bloque del DJ.
const BLOCK_SIZE = 6;
// Con esta cantidad o menos en espera se pide el siguiente bloque (sin esperar a vaciarse).
const LOW_WATER = 2;
// Cuántas urls del historial reciente cuentan como "ya vistas".
const HISTORY_SEEN = 20;
// Cuántas urls de la sesión actual se recuerdan para no repetir.
const PICKED_LIMIT = 50;
// Rotación de estilos de cruce en modo 'auto' (una vuelta por pista del DJ).
const STYLE_ROTATION = ['bass', 'crossfade', 'echo'];

// Mezcla (Fisher-Yates) con RNG inyectable para tests deterministas.
function shuffle(arr, rng = Math.random) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// urls que ya no deben volver a la sesión: cola + historial reciente + ya elegidas.
function buildSeen({ history = [], queueUrls = [], picked = [] } = {}) {
  const seen = new Set(queueUrls.filter(Boolean));
  for (const h of history.slice(-HISTORY_SEEN)) seen.add(h.url);
  for (const url of picked) seen.add(url);
  return seen;
}

// Elige el lado "directo" de biblioteca de un bloque. Devuelve `{ songs, seed }`:
// `songs` son pistas de favoritos/playlists listas para encolar y `seed` es la url
// de la que `djFill` pedirá relacionadas para completar el bloque (descubrimiento).
function pickBlock({
  favs = [],
  playlistSongs = [],
  history = [],
  current = null,
  queueUrls = [],
  picked = [],
  limit = BLOCK_SIZE,
  maxDuration = 0,
  rng = Math.random,
} = {}) {
  const seen = buildSeen({ history, queueUrls, picked });
  const usable = (s) => s && s.url && !seen.has(s.url) && !(maxDuration > 0 && s.duration && s.duration > maxDuration);

  // Semilla del descubrimiento: lo que suena > lo último reproducido > un favorito.
  const seed = current?.url ?? history[history.length - 1]?.url ?? favs.find((s) => s?.url)?.url ?? null;

  // La biblioteca ocupa el bloque menos los huecos que deja el descubrimiento.
  const libTarget = limit - (seed ? 2 : 0);
  const songs = [];
  const take = (pool, quota) => {
    for (const s of pool) {
      if (songs.length >= quota) break;
      if (!usable(s)) continue;
      songs.push(s);
      seen.add(s.url);
    }
  };

  // Mitad del bloque a favoritos y el resto a playlists (lo que sobre de una fuente
  // lo cubre la otra); con biblioteca vacía el bloque lo completa el descubrimiento.
  const favPool = shuffle(favs, rng);
  const plPool = shuffle(playlistSongs, rng);
  take(favPool, Math.ceil(libTarget / 2));
  take(plPool, libTarget);

  // Biblioteca no consumida: sirve para completar el bloque si el descubrimiento
  // viene corto (sin red, sin fallos) o no hay semilla.
  const rest = [...favPool, ...plPool].filter((s) => usable(s));
  return { songs, seed, rest };
}

// Favoritos + todas las playlists aplanadas de un usuario.
function libraryFor(userId) {
  const favs = library.listFavs(userId);
  const playlistSongs = library.listPlaylists(userId).flatMap((p) => library.loadPlaylist(userId, p.name) ?? []);
  return { favs, playlistSongs };
}

// Tamaño de la biblioteca que alimentará la sesión (para el mensaje de /djmode).
function sessionSummary(userId) {
  const favs = library.listFavs(userId).length;
  const playlists = library.listPlaylists(userId);
  return {
    favs,
    playlists: playlists.length,
    playlistSongs: playlists.reduce((n, p) => n + p.count, 0),
  };
}

// Estilo del cruce para la pista `index` (rotación) o el fijo configurado.
function styleFor(index, mode = 'auto') {
  if (mode && mode !== 'auto') return mode;
  const i = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0;
  return STYLE_ROTATION[i % STYLE_ROTATION.length];
}

module.exports = {
  BLOCK_SIZE,
  LOW_WATER,
  PICKED_LIMIT,
  STYLE_ROTATION,
  shuffle,
  buildSeen,
  pickBlock,
  libraryFor,
  sessionSummary,
  styleFor,
};
