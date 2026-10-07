const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const helpCmd = require('../commands/help');

// Cliente falso con los comandos reales cargados, igual que los ve el bot.
function fakeClient() {
  const dir = path.join(__dirname, '..', 'commands');
  const commands = new Map();
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const mod = require(path.join(dir, file));
    commands.set(mod.data.name, mod);
  }
  return { commands };
}

// Interacción falsa que captura la respuesta.
function fakeInteraction({ comando = null, focused = '' } = {}) {
  const sent = {};
  return {
    client: fakeClient(),
    sent,
    options: { getString: () => comando, getFocused: () => focused },
    reply: async (payload) => Object.assign(sent, payload),
    respond: async (choices) => {
      sent.choices = choices;
    },
  };
}

test('/help sin opciones lista todas las categorías con sus comandos', async () => {
  const it = fakeInteraction();
  await helpCmd.execute(it);

  const embed = it.sent.embeds[0].toJSON();
  assert.match(embed.title, /Ayuda/);
  const categories = embed.fields.map((f) => f.name);
  assert.ok(categories.includes('Reproducción'));
  assert.ok(categories.includes('General'));

  const all = embed.fields.map((f) => f.value).join('\n');
  assert.match(all, /\/queue/);
  assert.match(all, /\/status/);
  assert.match(embed.footer.text, /comando:</, 'debe invitar al detalle');
});

test('/help comando:<nombre> detalla argumentos, requisitos y ejemplos', async () => {
  const it = fakeInteraction({ comando: 'volume' });
  await helpCmd.execute(it);

  const embed = it.sent.embeds[0].toJSON();
  assert.equal(embed.title, 'Ayuda de /volume');
  assert.ok(embed.fields.some((f) => f.name === 'Argumentos' && /nivel/.test(f.value)));

  const reqs = embed.fields.find((f) => f.name === 'Requisitos');
  assert.match(reqs.value, /canal de voz/);
  assert.match(reqs.value, /DJ/);

  const ejemplos = embed.fields.find((f) => f.name === 'Ejemplos');
  assert.match(ejemplos.value, /\/volume nivel:50/);
});

test('/help acepta el nombre con barra inicial y en mayúsculas', async () => {
  const it = fakeInteraction({ comando: '/SKIP' });
  await helpCmd.execute(it);
  assert.equal(it.sent.embeds[0].toJSON().title, 'Ayuda de /skip');
});

test('un comando desconocido responde con error efímero', async () => {
  const it = fakeInteraction({ comando: 'noexiste' });
  await helpCmd.execute(it);

  assert.match(it.sent.content, /No existe el comando/);
  assert.ok(it.sent.flags, 'la respuesta debe ser efímera');
  assert.equal(it.sent.embeds, undefined);
});

test('el detalle lista los subcomandos con sus argumentos', async () => {
  const it = fakeInteraction({ comando: 'settings' });
  await helpCmd.execute(it);

  const embed = it.sent.embeds[0].toJSON();
  const subs = embed.fields.find((f) => f.name === 'Subcomandos');
  assert.match(subs.value, /\/settings dj/);
  assert.match(subs.value, /rol/, 'debe mostrar el argumento del subcomando');
});

test('el autocompletado sugiere nombres de comando', async () => {
  const it = fakeInteraction({ focused: 'vo' });
  await helpCmd.autocomplete(it);
  assert.deepEqual(
    it.sent.choices.map((c) => c.value),
    ['volume'],
  );

  const all = fakeInteraction({ focused: '' });
  await helpCmd.autocomplete(all);
  assert.ok(all.sent.choices.length > 5);
  assert.ok(all.sent.choices.length <= 25, 'como mucho 25 sugerencias');
});
