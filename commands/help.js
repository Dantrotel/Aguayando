const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

// Categorías, en el orden en que se muestran en /help.
const CATEGORIES = ['Reproducción', 'Cola', 'Audio', 'Biblioteca', 'Administración', 'General'];

// Argumentos de un comando o subcomando (tipo 1 = subcomando, 2 = grupo).
function argsOf(options) {
  return (options ?? []).filter((o) => o.type !== 1 && o.type !== 2);
}

// Línea de ayuda de un comando: su descripción, o sus subcomandos si los tiene.
function describeCommand(command) {
  const json = command.data.toJSON();
  const subs = (json.options ?? []).filter((o) => o.type === 1);
  const name = subs.length > 0 ? `/${json.name} ${subs.map((s) => s.name).join('|')}` : `/${json.name}`;
  return `**${name}** — ${json.description}`;
}

// Requisitos que aplica interactionCreate, traducidos a texto humano.
function requirementsOf(command) {
  const reqs = [];
  if (!command.allowOutsideVoice) reqs.push('Estar en un canal de voz');
  if (command.requiresQueue) reqs.push('Que haya algo reproduciéndose');
  if (command.djOnly) reqs.push('Ser DJ o moderador si hay 2 o más oyentes');
  return reqs;
}

// «**nombre** — descripción» de cada argumento, marcando los obligatorios.
function formatArgs(options) {
  return argsOf(options)
    .map((a) => `**${a.name}**${a.required ? '' : ' (opcional)'} — ${a.description}`)
    .join('\n');
}

// Embed de detalle de UN comando: qué hace, argumentos, requisitos y ejemplos.
function buildDetail(command) {
  const json = command.data.toJSON();
  const subs = (json.options ?? []).filter((o) => o.type === 1);
  const embed = new EmbedBuilder()
    .setColor(0x1db954)
    .setTitle(`Ayuda de /${json.name}`)
    .setDescription(json.description || 'Sin descripción.');

  if (subs.length > 0) {
    embed.addFields({
      name: 'Subcomandos',
      value: subs
        .map((s) => {
          const args = formatArgs(s.options);
          return `**/${json.name} ${s.name}** — ${s.description}${args ? `\n${args}` : ''}`;
        })
        .join('\n'),
    });
  } else {
    const args = formatArgs(json.options);
    if (args) embed.addFields({ name: 'Argumentos', value: args });
  }

  const reqs = requirementsOf(command);
  if (reqs.length > 0) embed.addFields({ name: 'Requisitos', value: reqs.map((r) => `• ${r}`).join('\n') });

  // Ejemplos declarados en el comando; si no tiene argumentos, basta el propio comando.
  const examples = command.examples?.length ? command.examples : [`/${json.name}`];
  embed.addFields({ name: 'Ejemplos', value: examples.map((e) => `\`${e}\``).join('\n') });

  return embed;
}

module.exports = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Muestra todos los comandos del bot')
    .addStringOption((opt) =>
      opt.setName('comando').setDescription('Comando a explicar en detalle').setAutocomplete(true),
    ),
  allowOutsideVoice: true, // es informativo: no necesita estar en un canal de voz
  examples: ['/help', '/help comando:queue'],

  // Sugiere nombres de comando mientras se escribe la opción `comando`.
  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase().replace(/^\//, '');
    const names = [...interaction.client.commands.values()]
      .map((c) => c.data.name)
      .filter((n) => n.startsWith(focused))
      .sort()
      .slice(0, 25);
    await interaction.respond(names.map((n) => ({ name: `/${n}`, value: n })));
  },

  async execute(interaction) {
    const requested = interaction.options.getString('comando');

    // Detalle de un comando concreto: /help comando:queue
    if (requested) {
      const name = requested.trim().toLowerCase().replace(/^\//, '');
      const command = interaction.client.commands.get(name);
      if (!command) {
        return interaction.reply({
          content: `❌ No existe el comando \`${name}\`. Escribe \`/help\` sin opciones para ver todos.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({ embeds: [buildDetail(command)] });
    }

    // Listado general: se construye desde los comandos cargados, así que los
    // nuevos se reflejan aquí solos.
    const commands = [...interaction.client.commands.values()];
    const byCategory = new Map(CATEGORIES.map((c) => [c, []]));
    for (const command of commands) {
      const category = command.category ?? 'General';
      if (!byCategory.has(category)) byCategory.set(category, []);
      byCategory.get(category).push(command);
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🎵 Ayuda — Bot de Música')
      .setDescription('La mayoría de comandos requieren estar **en un canal de voz**.')
      .setFooter({ text: 'Usa /help comando:<nombre> para ver el detalle de un comando.' });

    for (const [category, list] of byCategory) {
      if (list.length === 0) continue;
      embed.addFields({
        name: category,
        value: list
          .sort((a, b) => a.data.name.localeCompare(b.data.name))
          .map(describeCommand)
          .join('\n'),
        inline: false,
      });
    }

    return interaction.reply({ embeds: [embed] });
  },
};
