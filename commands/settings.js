const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const store = require('../lib/store');
const { queues, setLoop, setVolume, setAutoplay, notifyUpdate } = require('../lib/player');

module.exports = {
  category: 'Administración',
  examples: ['/settings volumen nivel:80', '/settings dj rol:@DJ', '/settings ver'],
  data: new SlashCommandBuilder()
    .setName('settings')
    .setDescription('Ajustes del servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('volumen')
        .setDescription('Volumen por defecto (0-200)')
        .addIntegerOption((opt) =>
          opt.setName('nivel').setDescription('Porcentaje').setRequired(true).setMinValue(0).setMaxValue(200),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('loop')
        .setDescription('Modo de repetición por defecto')
        .addStringOption((opt) =>
          opt
            .setName('modo')
            .setDescription('Modo')
            .setRequired(true)
            .addChoices(
              { name: 'Desactivado', value: 'off' },
              { name: 'Repetir pista', value: 'track' },
              { name: 'Repetir cola', value: 'queue' },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('autoplay')
        .setDescription('Reproducir relacionadas al terminar la cola')
        .addStringOption((opt) =>
          opt
            .setName('estado')
            .setDescription('Estado')
            .setRequired(true)
            .addChoices({ name: 'Activado', value: 'on' }, { name: 'Desactivado', value: 'off' }),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('dj')
        .setDescription('Rol de DJ (vacío para quitarlo)')
        .addRoleOption((opt) => opt.setName('rol').setDescription('Rol de DJ')),
    )
    .addSubcommand((sub) => sub.setName('ver').setDescription('Muestra la configuración actual')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;
    const data = store.load('guilds', {});
    const config = data[guildId] ?? (data[guildId] = {});

    if (sub === 'volumen') {
      const level = interaction.options.getInteger('nivel');
      config.volume = level / 100;
      store.save('guilds');
      if (queues.has(guildId)) setVolume(guildId, level / 100, interaction.member.voice.channel);
      return interaction.reply(`🔊 Volumen por defecto: **${level}%**.`);
    }

    if (sub === 'loop') {
      const mode = interaction.options.getString('modo');
      config.loop = mode;
      store.save('guilds');
      if (queues.has(guildId)) {
        setLoop(guildId, mode);
        notifyUpdate(guildId);
      }
      return interaction.reply(`🔁 Repetición por defecto: **${mode}**.`);
    }

    if (sub === 'autoplay') {
      const on = interaction.options.getString('estado') === 'on';
      setAutoplay(guildId, on);
      return interaction.reply(`📻 Autoplay: **${on ? 'activado' : 'desactivado'}**.`);
    }

    if (sub === 'dj') {
      const role = interaction.options.getRole('rol');
      config.djRoleId = role?.id ?? null;
      store.save('guilds');
      return interaction.reply(role ? `🎧 Rol de DJ: <@&${role.id}>.` : '🎧 Rol de DJ eliminado.');
    }

    if (sub === 'ver') {
      const dj = config.djRoleId ? `<@&${config.djRoleId}>` : '—';
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('⚙️ Configuración del servidor')
        .addFields(
          { name: 'Volumen', value: `${Math.round((config.volume ?? 1) * 100)}%`, inline: true },
          { name: 'Loop', value: config.loop ?? 'off', inline: true },
          { name: 'Autoplay', value: config.autoplay ? 'activado' : 'desactivado', inline: true },
          { name: 'Rol DJ', value: dj, inline: true },
        );
      return interaction.reply({ embeds: [embed] });
    }
  },
};
