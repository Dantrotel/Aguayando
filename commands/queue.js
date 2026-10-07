const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, getList } = require('../lib/player');
const { formatSong } = require('../lib/format');

module.exports = {
  category: 'Cola',
  data: new SlashCommandBuilder().setName('queue').setDescription('Muestra la cola de canciones'),

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    const list = queue ? getList(queue) : [];
    if (list.length === 0) {
      return interaction.reply({ content: '📭 La cola está vacía.', flags: MessageFlags.Ephemeral });
    }
    const text = list
      .map((s, i) => {
        const marker = i === 0 ? '▶️ ' : '';
        return marker + formatSong(s, i);
      })
      .join('\n');
    return interaction.reply(`📋 **Cola de canciones:**\n${text}`);
  },
};
