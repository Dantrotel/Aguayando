const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, notifyUpdate, ensurePlaying } = require('../lib/player');

module.exports = {
  category: 'Reproducción',
  data: new SlashCommandBuilder().setName('resume').setDescription('Reanuda la reproducción'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);

    if (queue.player.unpause()) {
      notifyUpdate(interaction.guildId);
      return interaction.reply('▶️ Reanudado.');
    }

    // No estaba pausado: si es una cola restaurada sin reproducir (player idle),
    // arrancarla desde la pista actual.
    const status = queue.player.state.status;
    if (queue.current && !queue.loading && (!status || status === 'idle')) {
      ensurePlaying(interaction.guildId, interaction.member.voice.channel);
      return interaction.reply('▶️ Reanudando la cola...');
    }

    if (queue.current) return interaction.reply('ℹ️ Ya se está reproduciendo.');
    return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
  },
};
