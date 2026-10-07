const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const ytdlp = require('../lib/ytdlp');
const { queues } = require('../lib/player');
const { formatDuration } = require('../lib/format');
const { version: botVersion } = require('../package.json');

module.exports = {
  category: 'General',
  data: new SlashCommandBuilder().setName('status').setDescription('Muestra el estado del bot'),
  allowOutsideVoice: true, // es informativo: no necesita estar en un canal de voz

  async execute(interaction) {
    await interaction.deferReply();

    // Las colas viven en memoria: sumarlas es la fuente de verdad real.
    let playing = 0;
    let queued = 0;
    for (const queue of queues.values()) {
      if (queue.current) playing++;
      queued += queue.songs.length + (queue.current ? 1 : 0);
    }

    const [ytVersion] = await Promise.all([ytdlp.version()]);
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('📊 Estado del bot')
      .addFields(
        { name: 'Latencia de API', value: `${interaction.client.ws.ping} ms`, inline: true },
        { name: 'Uptime', value: formatDuration(Math.floor(process.uptime())) ?? '—', inline: true },
        { name: 'Servidores', value: `${interaction.client.guilds.cache.size}`, inline: true },
        { name: 'Reproduciendo en', value: `${playing}`, inline: true },
        { name: 'Canciones en cola', value: `${queued}`, inline: true },
        { name: 'Versión del bot', value: botVersion ?? '—', inline: true },
        { name: 'Node', value: process.version, inline: true },
        { name: 'yt-dlp', value: ytVersion ?? 'no disponible', inline: true },
      );

    return interaction.editReply({ embeds: [embed] });
  },
};
