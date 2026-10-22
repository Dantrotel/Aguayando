const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, skip } = require('../lib/player');

module.exports = {
  category: 'Reproducción',
  djOnly: true, // con rol de DJ configurado y 2+ oyentes, solo DJ
  data: new SlashCommandBuilder().setName('skip').setDescription('Salta la canción actual'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    if (!queue.current) {
      return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
    }

    // Mismo criterio que los botones: hay que estar en el canal del bot si ya reproduce.
    const userChannelId = interaction.member?.voice?.channelId ?? null;
    const botChannelId = queue.channel?.id ?? queue.connection?.joinConfig?.channelId ?? null;
    if (botChannelId && userChannelId !== botChannelId) {
      return interaction.reply({
        content: '❌ Debes estar en el mismo canal de voz que el bot.',
        flags: MessageFlags.Ephemeral,
      });
    }

    skip(interaction.guildId, interaction.member?.voice?.channel ?? null);
    return interaction.reply('⏭️ Canción saltada.');
  },
};
