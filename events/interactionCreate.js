const { MessageFlags } = require('discord.js');
const logger = require('../lib/logger');
const { queues } = require('../lib/player');

module.exports = {
  name: 'interactionCreate',

  async execute(interaction, client) {
    // Botones del panel de control.
    if (interaction.isButton()) {
      try {
        const { handleButton, BUTTON_PREFIX } = require('../lib/ui');
        if (interaction.customId.startsWith(`${BUTTON_PREFIX}:`)) {
          return await handleButton(interaction);
        }
      } catch (err) {
        logger.error('Error en botón:', err);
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
