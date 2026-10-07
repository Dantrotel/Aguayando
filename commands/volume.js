const { SlashCommandBuilder } = require('discord.js');
const { setVolume, notifyUpdate } = require('../lib/player');

module.exports = {
  category: 'Audio',
  djOnly: true, // con rol de DJ configurado y 2+ oyentes, solo DJ
  examples: ['/volume nivel:50'],
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Ajusta el volumen (0-200)')
    .addIntegerOption((opt) =>
      opt.setName('nivel').setDescription('Volumen en porcentaje').setRequired(true).setMinValue(0).setMaxValue(200),
    ),
  requiresQueue: true,

  async execute(interaction) {
    const level = interaction.options.getInteger('nivel');
    setVolume(interaction.guildId, level / 100, interaction.member.voice.channel);
    notifyUpdate(interaction.guildId);
    return interaction.reply(`🔊 Volumen establecido en **${level}%**.`);
  },
};
