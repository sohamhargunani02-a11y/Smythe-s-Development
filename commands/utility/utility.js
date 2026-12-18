const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('utility')
    .setDescription('GxY Hosting || Utility server tools')
    .addSubcommand((s) => s.setName('ping').setDescription('Check bot latency & uptime'))
    .addSubcommand((s) => s.setName('serverinfo').setDescription('View server statistics'))
    .addSubcommand((s) =>
      s
        .setName('userinfo')
        .setDescription('Inspect a user account')
        .addUserOption((o) => o.setName('target').setDescription('Member to inspect'))
    )
    .addSubcommand((s) =>
      s
        .setName('announce')
        .setDescription('[Admin] Post a formatted GxY Hosting announcement')
        .addStringOption((o) => o.setName('title').setDescription('Announcement title').setRequired(true))
        .addStringOption((o) => o.setName('message').setDescription('Announcement body').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Target channel'))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'ping') {
      const uptimeSec = Math.floor(process.uptime());
      const embed = client.bwEmbed(
        '⚡ System Telemetry',
        `${client.brand.line}\nLive latency & runtime metrics.\n${client.brand.line}`,
        [
          { name: '📡 Gateway Ping', value: `\`${Math.max(0, client.ws.ping)}ms\``, inline: true },
          {
            name: '⏱️ Uptime',
            value: `\`${Math.floor(uptimeSec / 3600)}h ${Math.floor((uptimeSec % 3600) / 60)}m\``,
            inline: true
          },
          { name: '⌨️ Prefix', value: `\`${client.defaultPrefix || ','}\``, inline: true }
        ],
        { author: { name: '📊 STATUS  •  GxY Hosting || Utility' } }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'serverinfo') {
      const { guild } = interaction;
      const embed = client.bwEmbed(
        `🏛️ ${guild.name}`,
        `${client.brand.line}\nServer identity & creation details.\n${client.brand.line}`,
        [
          { name: '👑 Owner', value: `<@${guild.ownerId}>`, inline: true },
          { name: '👥 Members', value: `\`${guild.memberCount}\``, inline: true },
          { name: '📅 Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true }
        ],
        {
          author: { name: '📌 SERVER OVERVIEW  •  GxY Hosting' },
          thumbnail: guild.iconURL({ dynamic: true })
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'userinfo') {
      const user = interaction.options.getUser('target') || interaction.user;
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      const embed = client.bwEmbed(
        `👤 ${user.tag}`,
        `${client.brand.line}\nAccount & server membership overview.\n${client.brand.line}`,
        [
          { name: '🆔 User ID', value: `\`${user.id}\``, inline: true },
          { name: '🎂 Created', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
          {
            name: '📥 Joined',
            value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : '`N/A`',
            inline: true
          }
        ],
        {
          author: { name: '🪪 MEMBER PROFILE  •  GxY Hosting' },
          thumbnail: user.displayAvatarURL({ dynamic: true })
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'announce') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({
          content: '🔒 You need **Manage Server** permission to send announcements.',
          flags: MessageFlags.Ephemeral
        });
      }

      const title = interaction.options.getString('title', true);
      const message = interaction.options.getString('message', true);
      const target = interaction.options.getChannel('channel') || interaction.channel;

      const embed = client.bwLightEmbed(
        `📢 ${title}`,
        `${client.brand.line}\n${message}\n${client.brand.line}`,
        [],
        { author: { name: '📣 ANNOUNCEMENT  •  GxY Hosting || Utility' } }
      );

      await target.send({ embeds: [embed] });
      return interaction.reply({
        content: `✅ Announcement posted in ${target}.`,
        flags: MessageFlags.Ephemeral
      });
    }
  }
};
