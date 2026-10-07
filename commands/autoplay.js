const { SlashCommandBuilder } = require('discord.js');
const { setAutoplay } = require('../lib/player');

module.exports = {
  category: 'Audio',
  examples: ['/autoplay estado:on'],
  data: new SlashCommandBuilder()
    .setName('autoplay')
    .setDescription('Activa o desactiva la radio infinita (relacionadas al terminar la cola)')
    .addStringOption((opt) =>
      opt
        .setName('estado')
        .setDescription('Estado del autoplay')
        .setRequired(true)
        .addChoices({ name: 'Activado', value: 'on' }, { name: 'Desactivado', value: 'off' }),
    ),

  async execute(interaction) {
    const on = interaction.options.getString('estado') === 'on';
    setAutoplay(interaction.guildId, on);
    return interaction.reply(
      on
        ? '📻 Autoplay **activado**: al terminar la cola se encolarán canciones relacionadas.'
        : '📻 Autoplay **desactivado**.',
    );
  },
};
