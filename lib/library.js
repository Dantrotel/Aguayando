const store = require('./store');

const FILE = 'library';

// Estructura: { users: { [userId]: { favs: [song...] } }, playlists: { [userId]: { [name]: [song...] } } }
function db() {
  const data = store.load(FILE, { users: {}, playlists: {} });
  if (!data.users) data.users = {};
  if (!data.playlists) data.playlists = {};
  return data;
}

function userEntry(userId) {
  const data = db();
  if (!data.users[userId]) data.users[userId] = { favs: [] };
  if (!data.users[userId].favs) data.users[userId].favs = [];
  return data.users[userId];
}

// --- Favoritos ---

function addFav(userId, song) {
  const entry = userEntry(userId);
  if (entry.favs.some((s) => s.url === song.url)) return false;
  entry.favs.push({ title: song.title, url: song.url, duration: song.duration ?? null });
  store.save(FILE);
  return true;
}

function removeFav(userId, url) {
  const entry = userEntry(userId);
  const before = entry.favs.length;
  entry.favs = entry.favs.filter((s) => s.url !== url);
  if (entry.favs.length === before) return false;
  store.save(FILE);
  return true;
}

function listFavs(userId) {
  return [...userEntry(userId).favs];
}

// --- Playlists ---

function savePlaylist(userId, name, songs) {
  const data = db();
  if (!data.playlists[userId]) data.playlists[userId] = {};
  data.playlists[userId][name] = songs.map((s) => ({
    title: s.title,
    url: s.url,
    duration: s.duration ?? null,
    requestedBy: s.requestedBy,
  }));
  store.save(FILE);
}

function loadPlaylist(userId, name) {
  const data = db();
  return data.playlists[userId]?.[name] ? [...data.playlists[userId][name]] : null;
}

function listPlaylists(userId) {
  const data = db();
  const lists = data.playlists[userId] || {};
  return Object.entries(lists).map(([name, songs]) => ({ name, count: songs.length }));
}

function deletePlaylist(userId, name) {
  const data = db();
  if (!data.playlists[userId]?.[name]) return false;
  delete data.playlists[userId][name];
  store.save(FILE);
  return true;
}

module.exports = {
  addFav,
  removeFav,
  listFavs,
  savePlaylist,
  loadPlaylist,
  listPlaylists,
  deletePlaylist,
};
