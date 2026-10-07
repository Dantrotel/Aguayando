const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, notifyUpdate } = require('../lib/player');

module.exports = {
  category: 'Reproducción',
  data: new SlashCommandBuilder().setName('pause').setDescription('Pausa la reproducción'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    if (queue.player.state.status === 'paused') {
      return interaction.reply('⏸️ Ya está en pausa.');
    }
    // pause() solo funciona con audio en curso: nada sonando (p. ej. una cola
    // restaurada sin reproducir) o aún cargando.
    if (queue.loading) {
      return interaction.reply('⏳ Cargando la pista, espera un momento.');
    }
    if (!queue.player.pause()) {
      return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
    }
    notifyUpdate(interaction.guildId);
    return interaction.reply('⏸️ Pausado.');
  },
};
