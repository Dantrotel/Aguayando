const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

// Categorías, en el orden en que se muestran en /help.
const CATEGORIES = ['Reproducción', 'Cola', 'Audio', 'Biblioteca', 'Administración', 'General'];

// Línea de ayuda de un comando: su descripción, o sus subcomandos si los tiene.
function describeCommand(command) {
  const json = command.data.toJSON();
  const subs = (json.options ?? []).filter((o) => o.type === 1); // 1 = SUB_COMMAND
  const name = subs.length > 0 ? `/${json.name} ${subs.map((s) => s.name).join('|')}` : `/${json.name}`;
  return `**${name}** — ${json.description}`;
}

module.exports = {
  category: 'General',
  data: new SlashCommandBuilder().setName('help').setDescription('Muestra todos los comandos del bot'),
  allowOutsideVoice: true, // es informativo: no necesita estar en un canal de voz

  async execute(interaction) {
    // Se construye desde los comandos cargados: añadir un comando se refleja aquí solo.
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
      .setDescription('La mayoría de comandos requieren estar **en un canal de voz**.');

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
