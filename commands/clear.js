const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, clearUpcoming, notifyUpdate } = require('../lib/player');

module.exports = {
  category: 'Cola',
  djOnly: true, // con rol de DJ configurado y 2+ oyentes, solo DJ
  data: new SlashCommandBuilder().setName('clear').setDescription('Vacía la cola (deja la canción actual)'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    if (queue.songs.length === 0) {
      return interaction.reply({ content: '📭 No hay canciones en espera.', flags: MessageFlags.Ephemeral });
    }
    const removed = clearUpcoming(interaction.guildId);
    notifyUpdate(interaction.guildId);
    return interaction.reply(`🧹 Quitadas **${removed}** canciones de la cola.`);
  },
};
