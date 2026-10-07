const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatDuration, formatSong } = require('../lib/format');

test('formatDuration convierte segundos a m:ss', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(5), '0:05');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(226), '3:46');
});

test('formatDuration usa h:mm:ss para más de una hora', () => {
  assert.equal(formatDuration(3600), '1:00:00');
  assert.equal(formatDuration(3725), '1:02:05');
});

test('formatDuration devuelve null para valores inválidos', () => {
  assert.equal(formatDuration(null), null);
  assert.equal(formatDuration(undefined), null);
  assert.equal(formatDuration(NaN), null);
  assert.equal(formatDuration(-1), null);
});

test('formatSong incluye índice y duración', () => {
  assert.equal(formatSong({ title: 'Cancion', duration: 226 }, 0), '1. Cancion [3:46]');
  assert.equal(formatSong({ title: 'Cancion', duration: 10 }), 'Cancion [0:10]');
});

test('formatSong omite la duración si no está disponible', () => {
  assert.equal(formatSong({ title: 'Live', duration: null }, 1), '2. Live');
  assert.equal(formatSong({ title: 'Live' }), 'Live');
});
