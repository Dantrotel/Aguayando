require('dotenv').config();
const { Client, GatewayIntentBits, Events } = require('discord.js');
const config = require('./config');
const logger = require('./lib/logger');
const store = require('./lib/store');
const { loadCommands } = require('./lib/commands');
const { queues, saveAndDestroyAll, setChannelEmpty, setQueueUpdateHandler, restoreQueues } = require('./lib/player');
const { scheduleRender } = require('./lib/ui');
const interactionCreate = require('./events/interactionCreate');

config.validateConfig();
config.validateBinaries();
config.acquireLock();

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

client.commands = loadCommands();

// El player avisa aquí para refrescar el panel de control.
setQueueUpdateHandler((guildId) => scheduleRender(guildId));

client.once(Events.ClientReady, async (c) => {
  logger.info(`Bot conectado como ${c.user.tag}`);
  // Restaura las colas guardadas (y reanuda si procede).
  try {
    await restoreQueues(client);
  } catch (err) {
    logger.error('Error restaurando colas:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  await interactionCreate.execute(interaction, client);
  // Tras el comando puede haberse creado la cola: guarda el canal de texto
  // para colocar ahí el panel de control.
  if (interaction.guildId && interaction.channel?.isTextBased?.()) {
    const queue = queues.get(interaction.guildId);
    if (queue && !queue.textChannel) {
      queue.textChannel = interaction.channel;
      // El player ya puede dibujar/actualizar el panel.
      scheduleRender(interaction.guildId);
    }
  }
});

// Detecta si el canal de voz del bot se queda sin humanos para desconectarse.
client.on(Events.VoiceStateUpdate, (oldState, _newState) => {
  const guildId = oldState.guild.id;
  const queue = queues.get(guildId);
  if (!queue || !queue.connection) return;

  const botChannelId = queue.connection.joinConfig.channelId;
  const channel = oldState.guild.channels.cache.get(botChannelId);
  if (!channel) return;

  const humans = channel.members.filter((m) => !m.user.bot).size;
  setChannelEmpty(guildId, humans === 0);
});

process.on('unhandledRejection', (err) => logger.error('Promesa rechazada:', err));
process.on('uncaughtException', (err) => logger.error('Excepción no controlada:', err));

// ---- Apagado ordenado ----
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} recibido. Cerrando de forma ordenada...`);
  try {
    saveAndDestroyAll();
  } catch {}
  try {
    store.flushAll();
  } catch {}
  config.releaseLock();
  try {
    client.destroy();
  } catch {}
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

client.login(process.env.DISCORD_TOKEN);
