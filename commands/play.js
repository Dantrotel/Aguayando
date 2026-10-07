const { SlashCommandBuilder, MessageFlags, StringSelectMenuBuilder, ActionRowBuilder } = require('discord.js');
const ytdlp = require('../lib/ytdlp');
const { getQueue, enqueue, ensurePlaying } = require('../lib/player');
const { formatDuration } = require('../lib/format');
const { settings } = require('../config');

// Máximo de pistas que se encolan desde una playlist (seguridad).
const PLAYLIST_LIMIT = 50;
// Cooldown por usuario para evitar spam (ms).
const lastPlay = new Map();
// Resultados ofrecidos en un selector, por `${guildId}:${userId}` → { songs, expiresAt }.
const pendingSelects = new Map();
const SELECT_TTL_MS = 5 * 60 * 1000;

function onCooldown(userId) {
  if (settings.playCooldownMs <= 0) return false;
  const last = lastPlay.get(userId) ?? 0;
  if (Date.now() - last < settings.playCooldownMs) return true;
  lastPlay.set(userId, Date.now());
  return false;
}

// Encola una canción ya resuelta y devuelve el mensaje de respuesta.
function tryEnqueue(interaction, song) {
  const guildId = interaction.guildId;
  const channel = interaction.member.voice.channel;
  const queue = getQueue(guildId);
  const wasIdle = !queue.current;
  song.requestedBy = interaction.user.id;

  const res = enqueue(guildId, song);
  if (!res.ok) {
    if (res.reason === 'queue-full') {
      return { content: `❌ La cola está llena (máximo ${settings.maxQueueSize}).`, ephemeral: true };
    }
    if (res.reason === 'too-long') {
      return { content: '❌ Esa canción supera la duración máxima permitida.', ephemeral: true };
    }
    return { content: '❌ No se pudo agregar la canción.', ephemeral: true };
  }

  // ensurePlaying también reanuda una cola restaurada que quedó detenida
  // (player idle con `current` puesto); no depende de `wasIdle`.
  ensurePlaying(guildId, channel);
  return {
    content: wasIdle
      ? `🎶 Reproduciendo: **${song.title}**`
      : `✅ Agregada a la cola: **${song.title}** (posición ${res.position})`,
    ephemeral: false,
  };
}

module.exports = {
  category: 'Reproducción',
  examples: ['/play cancion:never gonna give you up', '/play cancion:https://youtu.be/dQw4w9WgXcQ'],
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

    // Búsqueda por texto: ofrecer un selector con los mejores resultados.
    if (!ytdlp.isUrl(query)) {
      const results = await ytdlp.search(query, 5);
      if (results.length === 0) return interaction.editReply('❌ No encontré resultados para esa búsqueda.');
      if (results.length === 1) return interaction.editReply(tryEnqueue(interaction, results[0]).content);

      const key = `${guildId}:${interaction.user.id}`;
      pendingSelects.set(key, { songs: results, expiresAt: Date.now() + SELECT_TTL_MS });
      setTimeout(() => pendingSelects.delete(key), SELECT_TTL_MS).unref?.();

      const select = new StringSelectMenuBuilder()
        .setCustomId(`play:select:${interaction.user.id}`)
        .setPlaceholder('Elige una canción…')
        .addOptions(
          results.map((song, i) => ({
            label: `${i + 1}. ${song.title}`.slice(0, 100),
            description: (formatDuration(song.duration) ?? 'duración desconocida').slice(0, 100),
            value: String(i),
          })),
        );

      return interaction.editReply({
        content: `🔎 Elige una canción para **${query}**:`,
        components: [new ActionRowBuilder().addComponents(select)],
      });
    }

    // Canción individual por URL: se reproduce directamente (sin selector).
    let song;
    try {
      song = await ytdlp.resolve(query);
    } catch {
      return interaction.editReply('❌ Error al buscar la canción.');
    }
    if (!song) return interaction.editReply('❌ No encontré resultados para esa búsqueda.');
    return interaction.editReply(tryEnqueue(interaction, song).content);
  },

  // Opción elegida en el selector (prefijo "play:").
  async handleSelect(interaction) {
    const userId = interaction.customId.split(':')[2]; // "play:select:<userId>"
    const guildId = interaction.guildId;

    if (interaction.user.id !== userId) {
      return interaction.reply({ content: '❌ Solo quien usó /play puede elegir.', flags: MessageFlags.Ephemeral });
    }

    const key = `${guildId}:${userId}`;
    const entry = pendingSelects.get(key);
    pendingSelects.delete(key);
    if (!entry || Date.now() > entry.expiresAt) {
      return interaction.reply({
        content: '⏳ El selector caducó; usa /play otra vez.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const song = entry.songs[Number.parseInt(interaction.values[0], 10)];
    if (!song) {
      return interaction.reply({ content: '❌ Opción no válida.', flags: MessageFlags.Ephemeral });
    }
    if (!interaction.member?.voice?.channel) {
      return interaction.reply({ content: '❌ Debes estar en un canal de voz.', flags: MessageFlags.Ephemeral });
    }

    const result = tryEnqueue(interaction, song);
    // El mensaje del selector se sustituye por la confirmación.
    return interaction.update({ content: result.content, embeds: [], components: [] });
  },
};
