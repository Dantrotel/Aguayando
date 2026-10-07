const { test } = require('node:test');
const assert = require('node:assert/strict');
const ytdlp = require('../lib/ytdlp');
const { isUrl, isPlaylistUrl } = ytdlp;

test('isUrl detecta URLs http(s)', () => {
  assert.equal(isUrl('https://www.youtube.com/watch?v=abc'), true);
  assert.equal(isUrl('http://example.com'), true);
  assert.equal(isUrl('tu deidad'), false);
  assert.equal(isUrl('  https://x.com  '), true);
});

test('isPlaylistUrl detecta el parámetro list', () => {
  assert.equal(isPlaylistUrl('https://www.youtube.com/watch?v=abc&list=PL123'), true);
  assert.equal(isPlaylistUrl('https://www.youtube.com/playlist?list=PL123'), true);
  assert.equal(isPlaylistUrl('https://www.youtube.com/watch?v=abc'), false);
  assert.equal(isPlaylistUrl('tu deidad'), false);
});

test('ffmpegArgs coloca el seek antes de -i', () => {
  const args = ytdlp.ffmpegArgs(1, 90000);
  const iIndex = args.indexOf('-i');
  const ssIndex = args.indexOf('-ss');
  assert.ok(ssIndex >= 0 && ssIndex < iIndex);
  assert.equal(args[ssIndex + 1], '90.000');
  // Sin volumen distinto de 1 no debe aparecer -af.
  assert.equal(args.includes('-af'), false);
});

test('ffmpegArgs añade ganancia con volumen != 1', () => {
  const args = ytdlp.ffmpegArgs(0.5, 0);
  assert.ok(args.includes('-af'));
  assert.equal(args[args.indexOf('-af') + 1], 'volume=0.5');
});

test('videoId extrae el id de distintas formas de URL', () => {
  assert.equal(ytdlp.videoId('https://www.youtube.com/watch?v=tZaX1zvWWKQ'), 'tZaX1zvWWKQ');
  assert.equal(ytdlp.videoId('https://youtu.be/tZaX1zvWWKQ'), 'tZaX1zvWWKQ');
  assert.equal(ytdlp.videoId('https://www.youtube.com/shorts/tZaX1zvWWKQ'), 'tZaX1zvWWKQ');
  assert.equal(ytdlp.videoId('no es url'), null);
});
