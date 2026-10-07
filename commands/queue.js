const {
  SlashCommandBuilder,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { queues, getList } = require('../lib/player');
const { formatSong } = require('../lib/format');

// Cancelaciones por página: cabe holgadamente en un embed (< 4096 caracteres).
const PER_PAGE = 10;

// Texto de la página `page` (0-based) de la lista completa de la cola.
function pageText(list, page) {
  const start = page * PER_PAGE;
  return list
    .slice(start, start + PER_PAGE)
    .map((s, i) => {
      const index = start + i;
      const marker = index === 0 ? '▶️ ' : '';
      return marker + formatSong(s, index);
    })
    .join('\n');
}

function buildEmbed(list, page, total) {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`📋 Cola de canciones — página ${page + 1}/${total}`)
    .setDescription(pageText(list, page))
    .setFooter({ text: `${list.length} en total · ${list.length - 1} en espera` });
}

function buildRows(page, total) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`queue:${page - 1}`)
        .setEmoji('⬅️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 0),
      new ButtonBuilder()
        .setCustomId('queue:noop')
        .setLabel(`${page + 1}/${total}`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId(`queue:${page + 1}`)
        .setEmoji('➡️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === total - 1),
    ),
  ];
}

module.exports = {
  category: 'Cola',
  data: new SlashCommandBuilder().setName('queue').setDescription('Muestra la cola de canciones'),

  async execute(interaction) {
    const queue = queues.get(interaction.guildId);
    const list = queue ? getList(queue) : [];
    if (list.length === 0) {
      return interaction.reply({ content: '📭 La cola está vacía.', flags: MessageFlags.Ephemeral });
    }
    const total = Math.max(1, Math.ceil(list.length / PER_PAGE));
    // Sin `content`: así la paginación sustituye siempre lo mismo al pulsar.
    return interaction.reply({ embeds: [buildEmbed(list, 0, total)], components: buildRows(0, total) });
  },

  // Botones ⬅️➡️ publicados por este mismo comando (prefijo "queue:").
  async handleButton(interaction) {
    const action = interaction.customId.split(':')[1];
    if (action === 'noop') return interaction.deferUpdate().catch(() => {});

    const queue = queues.get(interaction.guildId);
    const list = queue ? getList(queue) : [];
    if (list.length === 0) {
      return interaction.update({ content: '📭 La cola está vacía.', embeds: [], components: [] }).catch(() => {});
    }
    const total = Math.max(1, Math.ceil(list.length / PER_PAGE));
    const page = Math.min(Math.max(Number.parseInt(action, 10) || 0, 0), total - 1);
    return interaction.update({ embeds: [buildEmbed(list, page, total)], components: buildRows(page, total) });
  },
};
