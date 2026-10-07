const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-library-'));
process.env.DATA_DIR = TMP;

const { test } = require('node:test');
const assert = require('node:assert/strict');
const library = require('../lib/library');
const store = require('../lib/store');

const USER = 'user1';
const song = { title: 'Cancion', url: 'https://youtu.be/a', duration: 100 };

test('favoritos: add, list y remove', () => {
  assert.equal(library.addFav(USER, song), true);
  assert.equal(library.addFav(USER, song), false); // duplicado
  assert.equal(library.listFavs(USER).length, 1);
  assert.equal(library.removeFav(USER, song.url), true);
  assert.equal(library.listFavs(USER).length, 0);
});

test('favoritos persisten tras flush', () => {
  library.addFav(USER, { title: 'Otra', url: 'https://youtu.be/b', duration: 50 });
  store.flush('library');
  const raw = store.readJson('library', {});
  assert.equal(raw.users[USER].favs.length >= 1, true);
});

test('playlists: save, load, list y delete', () => {
  library.savePlaylist(USER, 'miLista', [song, { title: 'Dos', url: 'https://youtu.be/c' }]);
  const loaded = library.loadPlaylist(USER, 'miLista');
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].title, 'Cancion');

  const lists = library.listPlaylists(USER);
  assert.equal(lists.find((p) => p.name === 'miLista').count, 2);

  assert.equal(library.deletePlaylist(USER, 'miLista'), true);
  assert.equal(library.loadPlaylist(USER, 'miLista'), null);
});

test('loadPlaylist devuelve null si no existe', () => {
  assert.equal(library.loadPlaylist(USER, 'inexistente'), null);
});

test.after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});
