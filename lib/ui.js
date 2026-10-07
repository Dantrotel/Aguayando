const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const logger = require('./logger');
const { queues, skip, destroyQueue, shuffle, setLoop, notifyUpdate } = require('./player');
const { formatDuration } = require('./format');

const BUTTON_PREFIX = 'music';

// Construye los botones del panel según el estado de la cola.
function buildButtons(queue) {
  const isPaused = queue.player.state.status === 'paused';
  const loopMode = queue.loop;
  const loopStyle = loopMode === 'off' ? ButtonStyle.Secondary : ButtonStyle.Primary;
  const loopLabel = loopMode === 'track' ? '🔂' : '🔁';

  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`${BUTTON_PREFIX}:prev`).setEmoji('⏮️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${BUTTON_PREFIX}:toggle`)
      .setEmoji(isPaused ? '▶️' : '⏸️')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`${BUTTON_PREFIX}:skip`).setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`${BUTTON_PREFIX}:loop`).setLabel(loopLabel).setStyle(loopStyle),
    new ButtonBuilder().setCustomId(`${BUTTON_PREFIX}:shuffle`).setEmoji('🔀').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`${BUTTON_PREFIX}:stop`).setEmoji('⏹️').setStyle(ButtonStyle.Danger),
  );
}

// Construye el embed "reproduciendo ahora" para el panel.
function buildEmbed(queue) {
  const song = queue.current;
  const embed = new EmbedBuilder().setColor(0x1db954);
  if (!song) return embed.setTitle('⏹️ Sin reproducción');
  return embed
    .setTitle('🎶 Reproduciendo ahora')
    .setDescription(`**[${song.title}](${song.url})**`)
    .addFields(
      { name: 'Duración', value: formatDuration(song.duration) ?? 'desconocida', inline: true },
      { name: 'Volumen', value: `${Math.round(queue.volume * 100)}%`, inline: true },
      { name: 'En cola', value: `${queue.songs.length}`, inline: true },
    )
    .setFooter(song.requestedBy ? { text: `Pedida por ${song.requestedBy}` } : null);
}

// Envía o actualiza el panel en el canal de texto asociado a la cola.
async function renderPanel(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !queue.textChannel) return;
  try {
    const payload = { embeds: [buildEmbed(queue)], components: [buildButtons(queue)] };
    if (queue.panelMessage) await queue.panelMessage.edit(payload);
    else queue.panelMessage = await queue.textChannel.send(payload);
  } catch (err) {
    logger.debug('No se pudo renderizar el panel:', err.message);
    queue.panelMessage = null;
  }
}

const pendingScheduled = new Set();

// Refresca el panel con throttling (lo llama lib/player vía callback).
function scheduleRender(guildId) {
  const queue = queues.get(guildId);
  if (!queue || !queue.textChannel) return;
  if (pendingScheduled.has(guildId)) return;
  pendingScheduled.add(guildId);
  setTimeout(() => {
    pendingScheduled.delete(guildId);
    renderPanel(guildId);
  }, 800);
}

// Maneja los botones del panel.
async function handleButton(interaction) {
  const action = interaction.customId.split(':')[1];
  const guildId = interaction.guildId;
  const queue = queues.get(guildId);

  if (!queue) {
    return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
  }

  switch (action) {
    case 'toggle':
      if (queue.player.state.status === 'paused') queue.player.unpause();
      else queue.player.pause();
      break;
    case 'skip':
      skip(guildId);
      break;
    case 'stop':
      destroyQueue(guildId);
      await interaction
        .update({ embeds: [new EmbedBuilder().setColor(0x1db954).setTitle('⏹️ Sin reproducción')], components: [] })
        .catch(() => {});
      return;
    case 'shuffle':
      shuffle(guildId);
      break;
    case 'loop': {
      const next = queue.loop === 'off' ? 'track' : queue.loop === 'track' ? 'queue' : 'off';
      setLoop(guildId, next);
      break;
    }
    case 'prev': {
      const last = queue.history[queue.history.length - 2];
      if (!last) {
        return interaction.reply({ content: '❌ No hay una canción anterior.', flags: MessageFlags.Ephemeral });
      }
      queue.songs.unshift({ title: last.title, url: last.url, duration: last.duration, requestedBy: last.requestedBy });
      skip(guildId);
      break;
    }
    default:
      return;
  }

  await interaction.deferUpdate().catch(() => {});
  notifyUpdate(guildId);
}

module.exports = { scheduleRender, handleButton, BUTTON_PREFIX };
