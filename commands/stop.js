const { SlashCommandBuilder } = require('discord.js');
const { destroyQueue } = require('../lib/player');

module.exports = {
  category: 'Reproducción',
  data: new SlashCommandBuilder().setName('stop').setDescription('Detiene la música y desconecta el bot'),

  async execute(interaction) {
    destroyQueue(interaction.guildId);
    return interaction.reply('⏹️ Música detenida y bot desconectado.');
  },
};
