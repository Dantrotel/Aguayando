const { SlashCommandBuilder, MessageFlags, EmbedBuilder } = require('discord.js');
const library = require('../lib/library');
const { queues, enqueue, ensurePlaying } = require('../lib/player');

module.exports = {
  category: 'Biblioteca',
  examples: ['/fav add', '/fav list', '/fav play nombre:mi rola'],
  data: new SlashCommandBuilder()
    .setName('fav')
    .setDescription('Gestiona tus canciones favoritas')
    .addSubcommand((sub) => sub.setName('add').setDescription('Añade la canción actual a favoritos'))
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Quita una canción de favoritos')
        .addStringOption((opt) =>
          opt.setName('nombre').setDescription('Nombre del favorito').setRequired(true).setAutocomplete(true),
        ),
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('Lista tus favoritos'))
    .addSubcommand((sub) =>
      sub
        .setName('play')
        .setDescription('Reproduce un favorito')
        .addStringOption((opt) =>
          opt.setName('nombre').setDescription('Nombre del favorito').setRequired(true).setAutocomplete(true),
        ),
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase();
    const favs = library
      .listFavs(interaction.user.id)
      .filter((f) => f.title.toLowerCase().includes(focused))
      .slice(0, 25);
    await interaction.respond(favs.map((f) => ({ name: f.title.slice(0, 100), value: f.url })));
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const userId = interaction.user.id;

    if (sub === 'add') {
      const queue = queues.get(interaction.guildId);
      const song = queue?.current;
      if (!song) {
        return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
      }
      const added = library.addFav(userId, song);
      return interaction.reply(
        added ? `⭐ Añadido a favoritos: **${song.title}**.` : 'ℹ️ Esa canción ya está en tus favoritos.',
      );
    }

    if (sub === 'remove') {
      const url = interaction.options.getString('nombre');
      const ok = library.removeFav(userId, url);
      return interaction.reply(
        ok ? '🗑️ Favorito eliminado.' : { content: '❌ No se encontró ese favorito.', flags: MessageFlags.Ephemeral },
      );
    }

    if (sub === 'list') {
      const favs = library.listFavs(userId);
      if (favs.length === 0) {
        return interaction.reply({ content: '📭 No tienes favoritos.', flags: MessageFlags.Ephemeral });
      }
      const embed = new EmbedBuilder()
        .setColor(0xfee75c)
        .setTitle('⭐ Tus favoritos')
        .setDescription(favs.map((f, i) => `${i + 1}. ${f.title}`).join('\n'));
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'play') {
      const url = interaction.options.getString('nombre');
      const fav = library.listFavs(userId).find((f) => f.url === url);
      if (!fav) {
        return interaction.reply({ content: '❌ No se encontró ese favorito.', flags: MessageFlags.Ephemeral });
      }
      const guildId = interaction.guildId;
      const song = { title: fav.title, url: fav.url, duration: fav.duration, requestedBy: userId };
      const res = enqueue(guildId, song);
      if (!res.ok) return interaction.reply({ content: '❌ No se pudo agregar.', flags: MessageFlags.Ephemeral });
      // Arranca o reanuda (incluida una cola restaurada sin reproducir).
      ensurePlaying(guildId, interaction.member.voice.channel);
      if (res.position === 1) {
        return interaction.reply(`🎶 Reproduciendo favorito: **${fav.title}**.`);
      }
      return interaction.reply(`⭐ Favorito en la cola: **${fav.title}** (posición ${res.position}).`);
    }
  },
};
