const { MessageFlags } = require('discord.js');
const logger = require('../lib/logger');
const { queues } = require('../lib/player');
const { checkDj } = require('../lib/dj');

module.exports = {
  name: 'interactionCreate',

  async execute(interaction, client) {
    // Componentes interactivos (botones y menús): el prefijo del customId dice
    // quién los publica. "music" es el panel de lib/ui; el resto son comandos
    // (p. ej. "queue:2" pagina /queue y "play:select" es el selector de /play).
    if (interaction.isButton() || interaction.isStringSelectMenu()) {
      const prefix = interaction.customId.split(':')[0];
      const method = interaction.isButton() ? 'handleButton' : 'handleSelect';
      try {
        if (prefix === 'music' && interaction.isButton()) {
          const { handleButton, BUTTON_PREFIX } = require('../lib/ui');
          if (interaction.customId.startsWith(`${BUTTON_PREFIX}:`)) {
            return await handleButton(interaction);
          }
        }
        const command = client.commands.get(prefix);
        if (command && typeof command[method] === 'function') {
          return await command[method](interaction);
        }
      } catch (err) {
        logger.error('Error en componente:', err);
      }
      return;
    }

    // Autocompletado (p. ej. /play): no es un chat input command.
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (!command || !command.autocomplete) return;
      try {
        await command.autocomplete(interaction);
      } catch (err) {
        logger.debug('Error en autocompletado:', err.message);
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    const { guildId } = interaction;
    const member = interaction.member;

    // Todos los comandos requieren estar en un canal de voz, salvo allowOutsideVoice.
    try {
      if (!command.allowOutsideVoice && !member.voice.channel) {
        return await interaction.reply({
          content: '❌ Debes estar en un canal de voz.',
          flags: MessageFlags.Ephemeral,
        });
      }
    } catch {}

    // Comandos marcados como requiresQueue necesitan una reproducción activa.
    if (command.requiresQueue && !queues.get(guildId)?.current) {
      return interaction.reply({ content: '❌ No hay nada reproduciéndose.', flags: MessageFlags.Ephemeral });
    }

    // Rol DJ: con rol configurado y 2+ oyentes, los comandos fuertes son solo de DJ.
    if (command.djOnly) {
      const djError = checkDj(member, guildId, member.voice.channel);
      if (djError) return interaction.reply({ content: djError, flags: MessageFlags.Ephemeral });
    }

    try {
      await command.execute(interaction);
    } catch (err) {
      // Interacción expirada/consumida (p. ej. otra instancia del bot ya respondió):
      // no hay nada que responder, solo avisar sin stack trace.
      if (err.code === 10062 || err.code === 40060) {
        logger.warn('Interacción ya no válida (expirada o respondida por otra instancia).');
        return;
      }
      logger.error('Error ejecutando comando:', err);
      try {
        const msg = '❌ Ocurrió un error al ejecutar el comando.';
        if (interaction.deferred) await interaction.editReply(msg);
        else await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
      } catch {}
    }
  },
};
