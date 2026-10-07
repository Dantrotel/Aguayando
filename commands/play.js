const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const ytdlp = require('../lib/ytdlp');
const { getQueue, enqueue, ensurePlaying } = require('../lib/player');
const { settings } = require('../config');

// Máximo de pistas que se encolan desde una playlist (seguridad).
const PLAYLIST_LIMIT = 50;
// Cooldown por usuario para evitar spam (ms).
const lastPlay = new Map();

function onCooldown(userId) {
  if (settings.playCooldownMs <= 0) return false;
  const last = lastPlay.get(userId) ?? 0;
  if (Date.now() - last < settings.playCooldownMs) return true;
  lastPlay.set(userId, Date.now());
  return false;
}

module.exports = {
  category: 'Reproducción',
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Reproduce una canción de YouTube')
    .addStringOption((opt) =>
      opt.setName('cancion').setDescription('URL o nombre de la canción').setRequired(true).setAutocomplete(true),
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const suggestions = await ytdlp.autocomplete(focused);
    await interaction.respond(suggestions.map((s) => ({ name: s.slice(0, 100), value: s.slice(0, 100) })));
  },

  async execute(interaction) {
    if (onCooldown(interaction.user.id)) {
      return interaction.reply({
        content: '⏳ Espera un momento antes de volver a usar `/play`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply();
    const query = interaction.options.getString('cancion');
    const guildId = interaction.guildId;
    const channel = interaction.member.voice.channel;
    const queue = getQueue(guildId);
    const wasIdle = !queue.current;

    // Playlist: encolar varias canciones.
    if (ytdlp.isPlaylistUrl(query)) {
      let songs;
      try {
        songs = await ytdlp.resolvePlaylist(query);
      } catch {
        return interaction.editReply('❌ Error al leer la playlist.');
      }
      if (songs.length === 0) return interaction.editReply('❌ La playlist está vacía o no es accesible.');

      let added = 0;
      let full = false;
      for (const song of songs) {
        if (added >= PLAYLIST_LIMIT) break;
        song.requestedBy = interaction.user.id;
        const res = enqueue(guildId, song);
        if (!res.ok) {
          full = res.reason === 'queue-full';
          break;
        }
        added++;
      }
      // Encolar y arrancar si procede: ensurePlaying también reanuda una cola
      // restaurada que quedó detenida (player idle con `current` puesto).
      if (added > 0) ensurePlaying(guildId, channel);

      const extra = full ? ' (cola llena)' : '';
      return interaction.editReply(`📃 Playlist encolada: **${added}** canciones${extra}.`);
    }

    // Canción individual.
    let song;
    try {
      song = await ytdlp.resolve(query);
    } catch {
      return interaction.editReply('❌ Error al buscar la canción.');
    }
    if (!song) return interaction.editReply('❌ No encontré resultados para esa búsqueda.');

    song.requestedBy = interaction.user.id;
    const res = enqueue(guildId, song);

    if (!res.ok) {
      if (res.reason === 'queue-full')
        return interaction.editReply(`❌ La cola está llena (máximo ${settings.maxQueueSize}).`);
      if (res.reason === 'too-long')
        return interaction.editReply('❌ Esa canción supera la duración máxima permitida.');
      return interaction.editReply('❌ No se pudo agregar la canción.');
    }

    // ensurePlaying también reanuda una cola restaurada que quedó detenida
    // (player idle con `current` puesto); no depende de `wasIdle`.
    ensurePlaying(guildId, channel);
    if (wasIdle) {
      return interaction.editReply(`🎶 Reproduciendo: **${song.title}**`);
    }
    return interaction.editReply(`✅ Agregada a la cola: **${song.title}** (posición ${res.position})`);
  },
};
