const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { UserStatus, Warning } = require('../../utils/models');

function parseDurationMs(input) {
  if (!input) return null;
  const match = String(input)
    .trim()
    .toLowerCase()
    .match(/^(\d+)\s*(s|sec|m|min|h|hr|d|day|w|wk)s?$/);
  if (!match) return null;

  const value = Number.parseInt(match[1], 10);
  const unit = match[2][0];
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000
  };
  const ms = value * multipliers[unit];
  if (ms <= 0 || ms > 28 * 24 * 60 * 60 * 1000) return null;
  return ms;
}

module.exports = {
  parseDurationMs,
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Moderation & status tools for GxY Hosting || Utility')
    .addSubcommand((s) =>
      s
        .setName('kick')
        .setDescription('Kick a member from the server')
        .addUserOption((o) => o.setName('target').setDescription('Member to kick').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for kick'))
    )
    .addSubcommand((s) =>
      s
        .setName('ban')
        .setDescription('Ban a member from the server')
        .addUserOption((o) => o.setName('target').setDescription('User to ban').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for ban'))
    )
    .addSubcommand((s) =>
      s
        .setName('timeout')
        .setDescription('Timeout a member (e.g. 10m, 2h, 1d)')
        .addUserOption((o) => o.setName('target').setDescription('Member to timeout').setRequired(true))
        .addStringOption((o) =>
          o.setName('duration').setDescription('Duration (10m, 1h, 1d)').setRequired(true)
        )
        .addStringOption((o) => o.setName('reason').setDescription('Reason for timeout'))
    )
    .addSubcommand((s) =>
      s
        .setName('removetimeout')
        .setDescription('Remove an active timeout from a member')
        .addUserOption((o) => o.setName('target').setDescription('Member to untimeout').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason'))
    )
    .addSubcommand((s) =>
      s
        .setName('warn')
        .setDescription('Issue a formal warning to a member')
        .addUserOption((o) => o.setName('target').setDescription('Member to warn').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Warning reason').setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName('afk')
        .setDescription('Set your AFK status')
        .addStringOption((o) => o.setName('reason').setDescription('Optional AFK note'))
    )
    .addSubcommand((s) =>
      s
        .setName('busy')
        .setDescription('Set your Busy / Do-Not-Disturb note')
        .addStringOption((o) => o.setName('reason').setDescription('Optional busy note'))
    )
    .addSubcommand((s) => s.setName('unbusy').setDescription('Clear your Busy status')),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const actor = interaction.member;

    if (sub === 'afk') {
      const reason = interaction.options.getString('reason') || 'Away from keyboard';
      const now = Date.now();
      await UserStatus.findOneAndUpdate(
        { guildId: guild.id, userId: interaction.user.id },
        { $set: { afkReason: reason, afkSince: now } },
        { upsert: true }
      );

      const embed = client.bwEmbed(
        '💤 AFK Status Active',
        [
          client.brand.line,
          `<@${interaction.user.id}> is now **AFK** — sending a message clears this automatically.`,
          client.brand.line
        ].join('\n'),
        [
          { name: '📝 Reason', value: `> ${reason}`, inline: false },
          { name: '⏱️ Since', value: `<t:${Math.floor(now / 1000)}:R>`, inline: true }
        ],
        {
          author: { name: `💤 ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() }
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'busy') {
      const reason = interaction.options.getString('reason') || 'Focused on active tasks & orders';
      const now = Date.now();
      await UserStatus.findOneAndUpdate(
        { guildId: guild.id, userId: interaction.user.id },
        { $set: { busyReason: reason, busySince: now } },
        { upsert: true }
      );

      const embed = client.bwLightEmbed(
        '🔴 Busy Status Active',
        [
          client.brand.line,
          `<@${interaction.user.id}> is now **Busy** — pings will notify senders.`,
          client.brand.line
        ].join('\n'),
        [
          { name: '📝 Note', value: `> ${reason}`, inline: false },
          { name: '⏱️ Since', value: `<t:${Math.floor(now / 1000)}:R>`, inline: true }
        ],
        {
          author: { name: `🔴 ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() }
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'unbusy') {
      await UserStatus.findOneAndUpdate(
        { guildId: guild.id, userId: interaction.user.id },
        { $set: { busyReason: null, busySince: null } },
        { upsert: true }
      );

      const embed = client.bwEmbed(
        '🟢 Busy Status Cleared',
        [
          client.brand.line,
          `<@${interaction.user.id}> is now available again.`,
          client.brand.line
        ].join('\n'),
        [],
        {
          author: { name: `🟢 ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() }
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    const permMap = {
      kick: PermissionFlagsBits.KickMembers,
      ban: PermissionFlagsBits.BanMembers,
      timeout: PermissionFlagsBits.ModerateMembers,
      removetimeout: PermissionFlagsBits.ModerateMembers,
      warn: PermissionFlagsBits.ModerateMembers
    };
    const requiredPerm = permMap[sub];

    if (!actor?.permissions?.has(requiredPerm)) {
      return interaction.reply({
        content: '🔒 You do not have permission to run this moderation command.',
        flags: MessageFlags.Ephemeral
      });
    }

    const targetUser = interaction.options.getUser('target', true);
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

    if (targetUser.id === interaction.user.id) {
      return interaction.reply({ content: '❌ You cannot moderate yourself.', flags: MessageFlags.Ephemeral });
    }
    if (targetUser.id === client.user.id) {
      return interaction.reply({ content: '❌ I cannot moderate myself.', flags: MessageFlags.Ephemeral });
    }

    if (sub === 'kick') {
      if (!targetMember) {
        return interaction.reply({ content: '❌ Member not found in this server.', flags: MessageFlags.Ephemeral });
      }
      if (!targetMember.kickable) {
        return interaction.reply({
          content: '❌ Cannot kick this user (role hierarchy or missing bot permissions).',
          flags: MessageFlags.Ephemeral
        });
      }
      await targetMember.kick(`${reason} (by ${interaction.user.tag})`);

      await client.sendLog(
        guild,
        '👢 Member Kicked',
        `**Target:** <@${targetUser.id}> (\`${targetUser.tag}\`)\n**Moderator:** <@${interaction.user.id}>\n**Reason:** ${reason}`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '👢 Member Kicked',
        `${client.brand.line}\nRemoved **${targetUser.tag}** from **${guild.name}**.\n${client.brand.line}`,
        [
          { name: '👤 User', value: `<@${targetUser.id}> (\`${targetUser.id}\`)`, inline: true },
          { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
          { name: '📝 Reason', value: `> ${reason}`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'ban') {
      if (targetMember && !targetMember.bannable) {
        return interaction.reply({
          content: '❌ Cannot ban this user (role hierarchy or missing bot permissions).',
          flags: MessageFlags.Ephemeral
        });
      }
      await guild.members.ban(targetUser.id, { reason: `${reason} (by ${interaction.user.tag})` });

      await client.sendLog(
        guild,
        '🔨 Member Banned',
        `**Target:** <@${targetUser.id}> (\`${targetUser.tag}\`)\n**Moderator:** <@${interaction.user.id}>\n**Reason:** ${reason}`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '🔨 Member Banned',
        `${client.brand.line}\nBanned **${targetUser.tag}** from **${guild.name}**.\n${client.brand.line}`,
        [
          { name: '👤 User', value: `<@${targetUser.id}> (\`${targetUser.id}\`)`, inline: true },
          { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
          { name: '📝 Reason', value: `> ${reason}`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'timeout') {
      if (!targetMember) {
        return interaction.reply({ content: '❌ Member not found in this server.', flags: MessageFlags.Ephemeral });
      }
      if (!targetMember.moderatable) {
        return interaction.reply({
          content: '❌ Cannot timeout this user (role hierarchy or missing bot permissions).',
          flags: MessageFlags.Ephemeral
        });
      }
      const rawDuration = interaction.options.getString('duration', true);
      const durationMs = parseDurationMs(rawDuration);
      if (!durationMs) {
        return interaction.reply({
          content: '❌ Invalid duration. Use formats like `10m`, `2h`, `1d` (up to 28 days).',
          flags: MessageFlags.Ephemeral
        });
      }

      await targetMember.timeout(durationMs, `${reason} (by ${interaction.user.tag})`);
      const untilUnix = Math.floor((Date.now() + durationMs) / 1000);

      await client.sendLog(
        guild,
        '⏳ Member Timed Out',
        `**Target:** <@${targetUser.id}>\n**Duration:** \`${rawDuration}\`\n**Moderator:** <@${interaction.user.id}>\n**Reason:** ${reason}`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '⏳ Member Timed Out',
        `${client.brand.line}\nApplied a temporary timeout to <@${targetUser.id}>.\n${client.brand.line}`,
        [
          { name: '⏱️ Duration', value: `\`${rawDuration}\``, inline: true },
          { name: '⌛ Expires', value: `<t:${untilUnix}:R>`, inline: true },
          { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
          { name: '📝 Reason', value: `> ${reason}`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'removetimeout') {
      if (!targetMember) {
        return interaction.reply({ content: '❌ Member not found in this server.', flags: MessageFlags.Ephemeral });
      }
      await targetMember.timeout(null, `${reason} (by ${interaction.user.tag})`);

      await client.sendLog(
        guild,
        '🔓 Timeout Removed',
        `**Target:** <@${targetUser.id}>\n**Moderator:** <@${interaction.user.id}>\n**Reason:** ${reason}`,
        client.bwTheme.white
      );

      const embed = client.bwLightEmbed(
        '🔓 Timeout Removed',
        `${client.brand.line}\nCleared active timeout for <@${targetUser.id}>.\n${client.brand.line}`,
        [
          { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
          { name: '📝 Reason', value: `> ${reason}`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'warn') {
      await Warning.create({
        guildId: guild.id,
        userId: targetUser.id,
        moderatorId: interaction.user.id,
        reason,
        createdAt: Date.now()
      });
      const warnCount = await Warning.countDocuments({ guildId: guild.id, userId: targetUser.id });

      await client.sendLog(
        guild,
        '⚠️ Member Warned',
        `**Target:** <@${targetUser.id}> (Total Warns: \`${warnCount}\`)\n**Moderator:** <@${interaction.user.id}>\n**Reason:** ${reason}`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '⚠️ Official Warning Issued',
        `${client.brand.line}\n<@${targetUser.id}> has received a formal warning.\n${client.brand.line}`,
        [
          { name: '🔢 Total Warnings', value: `\`#${warnCount}\``, inline: true },
          { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
          { name: '📝 Reason', value: `> ${reason}`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }
  }
};
