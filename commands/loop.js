const { SlashCommandBuilder } = require('discord.js');
const { setLoop, notifyUpdate } = require('../lib/player');

const LABELS = { off: '➡️ Desactivado', track: '🔂 Repetir pista', queue: '🔁 Repetir cola' };

module.exports = {
  category: 'Cola',
  djOnly: true, // con rol de DJ configurado y 2+ oyentes, solo DJ
  examples: ['/loop modo:track', '/loop modo:queue'],
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Configura la repetición')
    .addStringOption((opt) =>
      opt
        .setName('modo')
        .setDescription('Modo de repetición')
        .setRequired(true)
        .addChoices(
          { name: 'Desactivado', value: 'off' },
          { name: 'Repetir pista', value: 'track' },
          { name: 'Repetir cola', value: 'queue' },
        ),
    ),
  requiresQueue: true,

  async execute(interaction) {
    const mode = interaction.options.getString('modo');
    setLoop(interaction.guildId, mode);
    notifyUpdate(interaction.guildId);
    return interaction.reply(`Repetición: **${LABELS[mode]}**.`);
  },
};
