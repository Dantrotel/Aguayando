const { SlashCommandBuilder, MessageFlags, EmbedBuilder } = require('discord.js');
const library = require('../lib/library');
const { getQueue, getList, enqueue, ensurePlaying } = require('../lib/player');

module.exports = {
  category: 'Biblioteca',
  examples: ['/playlist save nombre:fiesta', '/playlist load nombre:fiesta', '/playlist list'],
  data: new SlashCommandBuilder()
    .setName('playlist')
    .setDescription('Guarda y carga tus playlists')
    .addSubcommand((sub) =>
      sub
        .setName('save')
        .setDescription('Guarda la cola actual como una playlist')
        .addStringOption((opt) => opt.setName('nombre').setDescription('Nombre de la playlist').setRequired(true)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('load')
        .setDescription('Carga una playlist en la cola')
        .addStringOption((opt) =>
          opt.setName('nombre').setDescription('Nombre de la playlist').setRequired(true).setAutocomplete(true),
        ),
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('Lista tus playlists guardadas'))
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Elimina una playlist')
        .addStringOption((opt) =>
          opt.setName('nombre').setDescription('Nombre de la playlist').setRequired(true).setAutocomplete(true),
        ),
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase();
    const names = library
      .listPlaylists(interaction.user.id)
      .map((p) => p.name)
      .filter((n) => n.toLowerCase().includes(focused))
      .slice(0, 25);
    await interaction.respond(names.map((n) => ({ name: n, value: n })));
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const userId = interaction.user.id;

    if (sub === 'save') {
      const name = interaction.options.getString('nombre');
      const queue = getQueue(interaction.guildId);
      const songs = getList(queue);
      if (songs.length === 0) {
        return interaction.reply({ content: '📭 No hay canciones para guardar.', flags: MessageFlags.Ephemeral });
      }
      library.savePlaylist(userId, name, songs);
      return interaction.reply(`💾 Playlist **${name}** guardada con **${songs.length}** canciones.`);
    }

    if (sub === 'load') {
      const name = interaction.options.getString('nombre');
      const songs = library.loadPlaylist(userId, name);
      if (!songs) {
        return interaction.reply({ content: `❌ No existe la playlist **${name}**.`, flags: MessageFlags.Ephemeral });
      }
      let added = 0;
      for (const song of songs) {
        song.requestedBy = song.requestedBy ?? userId;
        if (!enqueue(interaction.guildId, song).ok) break;
        added++;
      }
      // También reanuda una cola restaurada que quedó detenida.
      if (added > 0) ensurePlaying(interaction.guildId, interaction.member.voice.channel);
      return interaction.reply(`📃 Playlist **${name}** cargada: **${added}** canciones.`);
    }

    if (sub === 'list') {
      const lists = library.listPlaylists(userId);
      if (lists.length === 0) {
        return interaction.reply({ content: '📭 No tienes playlists guardadas.', flags: MessageFlags.Ephemeral });
      }
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('🎵 Tus playlists')
        .setDescription(lists.map((p) => `**${p.name}** — ${p.count} canciones`).join('\n'));
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'delete') {
      const name = interaction.options.getString('nombre');
      const ok = library.deletePlaylist(userId, name);
      return interaction.reply(
        ok
          ? { content: `🗑️ Playlist **${name}** eliminada.` }
          : { content: `❌ No existe la playlist **${name}**.`, flags: MessageFlags.Ephemeral },
      );
    }
  },
};
