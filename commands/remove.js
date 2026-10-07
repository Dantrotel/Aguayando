const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { queues, getList, removeAt, notifyUpdate } = require('../lib/player');

module.exports = {
  category: 'Cola',
  examples: ['/remove posicion:5'],
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Quita una canción de la cola')
    .addIntegerOption((opt) =>
      opt.setName('posicion').setDescription('Posición en la cola (según /queue)').setRequired(true).setMinValue(1),
    ),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    const total = getList(queue).length;
    const pos = interaction.options.getInteger('posicion');
    if (pos > total) {
      return interaction.reply({
        content: `❌ Solo hay ${total} canciones en la cola.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const removed = removeAt(interaction.guildId, pos, interaction.member.voice.channel);
    notifyUpdate(interaction.guildId);
    return interaction.reply(`🗑️ Quitada: **${removed?.title ?? '?'}**.`);
  },
};
