const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, registerSkipVote } = require('../lib/player');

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

    const vote = registerSkipVote(interaction.guildId, interaction.user.id, interaction.member.voice.channel);

    if (vote.reason === 'wrong-channel') {
      return interaction.reply({
        content: '❌ Debes estar en el mismo canal de voz que el bot.',
        flags: MessageFlags.Ephemeral,
      });
    }
    // Con 3+ oyentes la decisión es de la mayoría.
    if (!vote.skipped) {
      return interaction.reply(`🗳️ Voto para saltar registrado: **${vote.votes}/${vote.needed}**.`);
    }
    return interaction.reply('⏭️ Canción saltada.');
  },
};
