const { SlashCommandBuilder } = require('discord.js');
const ytdlp = require('../lib/ytdlp');
const { getQueue, playNext, ensurePlaying } = require('../lib/player');
const { settings } = require('../config');

module.exports = {
  category: 'Reproducción',
  examples: ['/playnext cancion:bohemian rhapsody'],
  data: new SlashCommandBuilder()
    .setName('playnext')
    .setDescription('Reproduce una canción justo después de la actual')
    .addStringOption((opt) =>
      opt.setName('cancion').setDescription('URL o nombre de la canción').setRequired(true).setAutocomplete(true),
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const suggestions = await ytdlp.autocomplete(focused);
    await interaction.respond(suggestions.map((s) => ({ name: s.slice(0, 100), value: s.slice(0, 100) })));
  },

  async execute(interaction) {
    await interaction.deferReply();
    const query = interaction.options.getString('cancion');
    const guildId = interaction.guildId;
    const channel = interaction.member.voice.channel;
    const queue = getQueue(guildId);
    const wasIdle = !queue.current;

    let song;
    try {
      song = await ytdlp.resolve(query);
    } catch {
      return interaction.editReply('❌ Error al buscar la canción.');
    }
    if (!song) return interaction.editReply('❌ No encontré resultados para esa búsqueda.');
    if (settings.maxSongDuration > 0 && song.duration && song.duration > settings.maxSongDuration) {
      return interaction.editReply('❌ Esa canción supera la duración máxima permitida.');
    }

    song.requestedBy = interaction.user.id;
    const ok = playNext(guildId, song);
    if (!ok) return interaction.editReply(`❌ La cola está llena (máximo ${settings.maxQueueSize}).`);

    // Arranca o reanuda siempre que el player esté detenido (una cola restaurada
    // sin reproducir también cuenta); ensurePlaying no hace nada si ya suena.
    ensurePlaying(guildId, channel);
    if (wasIdle) {
      return interaction.editReply(`🎶 Reproduciendo: **${song.title}**`);
    }
    return interaction.editReply(`⏭️ A continuación: **${song.title}**`);
  },
};
