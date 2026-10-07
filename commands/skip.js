const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, skip } = require('../lib/player');

module.exports = {
  category: 'Reproducción',
  data: new SlashCommandBuilder().setName('skip').setDescription('Salta la canción actual'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    if (!queue.current) {
      return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
    }
    // El canal del usuario: si la cola estaba detenida, la siguiente arranca aquí.
    skip(interaction.guildId, interaction.member.voice.channel);
    return interaction.reply('⏭️ Canción saltada.');
  },
};
