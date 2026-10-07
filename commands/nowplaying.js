const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const { queues, currentPositionMs } = require('../lib/player');
const { formatDuration } = require('../lib/format');

module.exports = {
  category: 'Cola',
  data: new SlashCommandBuilder().setName('nowplaying').setDescription('Muestra la canción actual'),
  requiresQueue: true,

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    const song = queue.current;
    if (!song) {
      return interaction.reply({ content: '📭 No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
    }
    const progress = currentPositionMs(queue); // incluye el desplazamiento de un seek previo

    const embed = new EmbedBuilder()
      .setColor(0x1db954)
      .setTitle('🎶 Reproduciendo ahora')
      .setDescription(`**[${song.title}](${song.url})**`)
      .addFields(
        { name: 'Duración', value: formatDuration(song.duration) ?? 'desconocida', inline: true },
        { name: 'Transcurrido', value: formatDuration(Math.floor(progress / 1000)) ?? '0:00', inline: true },
        { name: 'Volumen', value: `${Math.round(queue.volume * 100)}%`, inline: true },
      );

    if (song.thumbnail) embed.setThumbnail(song.thumbnail);
    // Mención real en un campo: el texto del pie no renderiza menciones.
    if (song.requestedBy) embed.addFields({ name: 'Pedida por', value: `<@${song.requestedBy}>`, inline: true });
    if (queue.loop !== 'off') {
      embed.addFields({ name: 'Bucle', value: queue.loop === 'track' ? '🔂 Pista' : '🔁 Cola', inline: true });
    }

    return interaction.reply({ embeds: [embed] });
  },
};
