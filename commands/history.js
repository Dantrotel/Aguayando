const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const { queues } = require('../lib/player');
const { formatSong } = require('../lib/format');

module.exports = {
  category: 'Cola',
  data: new SlashCommandBuilder().setName('history').setDescription('Muestra las últimas canciones reproducidas'),

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    const history = queue?.history ?? [];
    if (history.length === 0) {
      return interaction.reply({ content: '📭 Aún no se ha reproducido nada.', flags: MessageFlags.Ephemeral });
    }
    const recent = history.slice(-15).reverse();
    const list = recent.map((s, i) => formatSong(s, i)).join('\n');
    const embed = new EmbedBuilder().setColor(0x5865f2).setTitle('🕘 Historial reciente').setDescription(list);
    return interaction.reply({ embeds: [embed] });
  },
};
