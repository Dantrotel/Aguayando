const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const COMMANDS_DIR = path.join(__dirname, '..', 'commands');
const CATEGORIES = ['Reproducción', 'Cola', 'Audio', 'Biblioteca', 'Administración', 'General'];
// Comandos con restricción de DJ: exactamente la lista acordada con el usuario.
const DJ_ONLY = ['clear', 'loop', 'skip', 'stop', 'volume'];

// Todo comando debe cumplir el contrato de lib/commands.js para que
// el cargador dinámico y /help funcionen sin importar lo que se añada.
test('todo comando cumple el contrato: data, execute, nombre único y categoría', () => {
  const files = fs.readdirSync(COMMANDS_DIR).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 21, 'se esperaban al menos 21 comandos');

  const names = new Set();
  for (const file of files) {
    const mod = require(path.join(COMMANDS_DIR, file));
    assert.ok(mod.data, `${file}: falta data`);
    assert.equal(typeof mod.execute, 'function', `${file}: falta execute`);
    assert.ok(mod.data.name, `${file}: data sin nombre`);
    assert.ok(!names.has(mod.data.name), `comando duplicado: ${mod.data.name}`);
    names.add(mod.data.name);
    assert.ok(
      CATEGORIES.includes(mod.category),
      `${file}: categoría "${mod.category}" no es una de ${CATEGORIES.join(', ')}`,
    );
  }
  assert.ok(names.has('help'), 'falta el comando /help');
});

test('los comandos restringidos a DJ coinciden con la lista acordada', () => {
  const djOnly = fs
    .readdirSync(COMMANDS_DIR)
    .filter((f) => f.endsWith('.js'))
    .map((file) => require(path.join(COMMANDS_DIR, file)))
    .filter((mod) => mod.djOnly)
    .map((mod) => mod.data.name)
    .sort();
  assert.deepEqual(djOnly, DJ_ONLY);
});
