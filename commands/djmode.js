const { SlashCommandBuilder } = require('discord.js');
const { setDjMode } = require('../lib/player');
const { sessionSummary } = require('../lib/djmode');

module.exports = {
  category: 'Audio',
  examples: ['/djmode estado:on'],
  data: new SlashCommandBuilder()
    .setName('djmode')
    .setDescription('Sesión DJ: música infinita personalizada con tus favoritos, playlists e historial')
    .addStringOption((opt) =>
      opt
        .setName('estado')
        .setDescription('Estado del modo DJ')
        .setRequired(true)
        .addChoices({ name: 'Activado', value: 'on' }, { name: 'Desactivado', value: 'off' }),
    ),

  async execute(interaction) {
    const on = interaction.options.getString('estado') === 'on';
    const guildId = interaction.guildId;

    if (!on) {
      setDjMode(guildId, false);
      return interaction.reply('🎧 Modo DJ **desactivado**: el relleno vuelve a ser el del autoplay, si está activo.');
    }

    const userId = interaction.user.id;
    const channel = interaction.member?.voice?.channel ?? null;
    setDjMode(guildId, true, userId, channel);

    const s = sessionSummary(userId);
    const parts = [];
    if (s.favs > 0) parts.push(`**${s.favs}** favoritos`);
    if (s.playlists > 0) {
      parts.push(`**${s.playlists}** playlist${s.playlists === 1 ? '' : 's'} (**${s.playlistSongs}** canciones)`);
    }
    if (parts.length === 0) {
      return interaction.reply(
        '🎧 Modo DJ **activado**, pero tu biblioteca está vacía: por ahora pincharé relacionadas de lo que suene o pidas. ' +
          'Añade favoritos (`/fav add`) y playlists (`/playlist save`) para que la sesión te conozca mejor.',
      );
    }
    return interaction.reply(
      `🎧 Modo DJ **activado**: sesión infinita con ${parts.join(', ')} e historial del servidor.`,
    );
  },
};
