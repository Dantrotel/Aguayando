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
  assert.ok(files.length >= 22, 'se esperaban al menos 22 comandos');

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

test('los examples, si existen, son ejemplos de uso que empiezan por /', () => {
  const files = fs.readdirSync(COMMANDS_DIR).filter((f) => f.endsWith('.js'));
  let conEjemplos = 0;
  for (const file of files) {
    const mod = require(path.join(COMMANDS_DIR, file));
    if (mod.examples == null) continue;
    assert.ok(Array.isArray(mod.examples), `${file}: examples debe ser un array`);
    assert.ok(mod.examples.length > 0, `${file}: examples no puede estar vacío`);
    for (const example of mod.examples) {
      assert.equal(typeof example, 'string', `${file}: ejemplo sin texto`);
      assert.match(example, /^\//, `${file}: el ejemplo debe empezar por / (${example})`);
    }
    conEjemplos++;
  }
  // Los comandos con argumentos deben explicarse; sin ejemplo no sirve el detalle.
  assert.ok(conEjemplos >= 10, `se esperaban examples en al menos 10 comandos, hay ${conEjemplos}`);
});
