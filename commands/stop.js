const { SlashCommandBuilder } = require('discord.js');
const { destroyQueue } = require('../lib/player');

module.exports = {
  category: 'Reproducción',
  djOnly: true, // con rol de DJ configurado y 2+ oyentes, solo DJ
  data: new SlashCommandBuilder().setName('stop').setDescription('Detiene la música y desconecta el bot'),

  async execute(interaction) {
    destroyQueue(interaction.guildId);
    return interaction.reply('⏹️ Música detenida y bot desconectado.');
  },
};
