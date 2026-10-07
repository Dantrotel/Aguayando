const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, shuffle, notifyUpdate } = require('../lib/player');

module.exports = {
  category: 'Cola',
  data: new SlashCommandBuilder().setName('shuffle').setDescription('Mezcla la cola de canciones'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    if (queue.songs.length < 2) {
      return interaction.reply({
        content: '❌ Se necesitan al menos 2 canciones en espera para mezclar.',
        flags: MessageFlags.Ephemeral,
      });
    }
    shuffle(interaction.guildId);
    notifyUpdate(interaction.guildId);
    return interaction.reply('🔀 Cola mezclada.');
  },
};
