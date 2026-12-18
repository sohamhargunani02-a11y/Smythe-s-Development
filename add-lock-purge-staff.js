const fs = require('fs');
const path = require('path');

function writeFileSafe(relPath, content) {
  const fullPath = path.join(process.cwd(), relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('Updated ' + relPath);
}

writeFileSafe(
  'commands/moderation/mod.js',
  `const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  PresenceUpdateStatus,
  ActivityType,
  MessageFlags
} = require('discord.js');
const { UserStatus, Warning } = require('../../utils/models');

const STAFF_BASE_ROLE_ID = '1580944931604930671';

const STAFF_TIERS = [
  { level: 1, name: 'Trial Moderator', roleId: '1580945728178749594' },
  { level: 2, name: 'Moderator', roleId: '1580944876940300451' },
  { level: 3, name: 'Senior Moderator', roleId: '1580944800729927801' },
  { level: 4, name: 'Head Moderator', roleId: '1580944724833861703' },
  { level: 5, name: 'Staff Manager', roleId: '1580944264677036032' },
  { level: 6, name: 'Admin', roleId: '1580944380045303869' },
  { level: 7, name: 'Senior Admin', roleId: '1580944149035618377' },
  { level: 8, name: 'Lead Bot Developer', roleId: '1580944085999554641' }
];

const ALL_STAFF_ROLE_IDS = [
  STAFF_BASE_ROLE_ID,
  ...STAFF_TIERS.map((t) => t.roleId)
];

function getMemberTierIndex(member) {
  if (!member?.roles?.cache) return -1;
  let highest = -1;
  for (let i = 0; i < STAFF_TIERS.length; i++) {
    if (member.roles.cache.has(STAFF_TIERS[i].roleId)) {
      highest = i;
    }
  }
  return highest;
}

function parseDurationMs(input) {
  if (!input) return null;
  const match = String(input)
    .trim()
    .toLowerCase()
    .match(/^(\\d+)\\s*(s|sec|m|min|h|hr|d|day|w|wk)s?$/);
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

function setBotPresenceStatus(client, status) {
  if (!client?.user) return;
  client.user.setPresence({
    activities: [
      {
        name: 'GxY Hosting || Utility | ' + (client.defaultPrefix || ',') + 'help',
        type: ActivityType.Watching
      }
    ],
    status
  });
}

module.exports = {
  STAFF_TIERS,
  STAFF_BASE_ROLE_ID,
  ALL_STAFF_ROLE_IDS,
  getMemberTierIndex,
  parseDurationMs,
  setBotPresenceStatus,
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Moderation, staff hierarchy, channel & status tools for GxY Hosting || Utility')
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
        .setName('lock')
        .setDescription('Lock the current channel for @everyone')
        .addStringOption((o) => o.setName('reason').setDescription('Lock reason'))
    )
    .addSubcommand((s) =>
      s
        .setName('unlock')
        .setDescription('Unlock the current channel for @everyone')
        .addStringOption((o) => o.setName('reason').setDescription('Unlock reason'))
    )
    .addSubcommand((s) =>
      s
        .setName('purge')
        .setDescription('Bulk delete recent messages in this channel (1-100)')
        .addIntegerOption((o) =>
          o
            .setName('amount')
            .setDescription('Number of messages to delete (1-100)')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(100)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('hire')
        .setDescription('Hire a user into Trial Moderator (Tier 1)')
        .addUserOption((o) => o.setName('target').setDescription('User to hire').setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName('promote')
        .setDescription('Promote a staff member to the next tier')
        .addUserOption((o) => o.setName('target').setDescription('Staff member to promote').setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName('demote')
        .setDescription('Demote a staff member to the previous tier')
        .addUserOption((o) => o.setName('target').setDescription('Staff member to demote').setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName('fire')
        .setDescription('Remove all staff roles from a user')
        .addUserOption((o) => o.setName('target').setDescription('Staff member to fire').setRequired(true))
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
        .setDescription('Set your Busy / Do-Not-Disturb note (sets bot status to DND)')
        .addStringOption((o) => o.setName('reason').setDescription('Optional busy note'))
    )
    .addSubcommand((s) =>
      s.setName('unbusy').setDescription('Clear your Busy status (sets bot status to Online)')
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const actor = interaction.member;

    // Status commands: afk, busy, unbusy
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
          '<@' + interaction.user.id + '> is now marked **AFK**.',
          client.brand.line
        ].join('\\n'),
        [
          { name: '📝 Reason', value: '> ' + reason, inline: false },
          { name: '⏱️ Since', value: '<t:' + Math.floor(now / 1000) + ':R>', inline: true }
        ],
        {
          author: { name: '💤 ' + interaction.user.tag, iconURL: interaction.user.displayAvatarURL() }
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'busy') {
      const reason = interaction.options.getString('reason') || 'Focused on active orders & tasks';
      const now = Date.now();
      await UserStatus.findOneAndUpdate(
        { guildId: guild.id, userId: interaction.user.id },
        { $set: { busyReason: reason, busySince: now } },
        { upsert: true }
      );

      setBotPresenceStatus(client, PresenceUpdateStatus.DoNotDisturb);

      const embed = client.bwLightEmbed(
        '🔴 Busy Mode Active  •  Bot Set to DND',
        [
          client.brand.line,
          '<@' + interaction.user.id + '> is now **Busy** and bot presence is set to **Do Not Disturb**.',
          client.brand.line
        ].join('\\n'),
        [
          { name: '📝 Note', value: '> ' + reason, inline: false },
          { name: '🌙 Presence', value: '\`DND\`', inline: true },
          { name: '⏱️ Since', value: '<t:' + Math.floor(now / 1000) + ':R>', inline: true }
        ],
        {
          author: { name: '🔴 ' + interaction.user.tag, iconURL: interaction.user.displayAvatarURL() }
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

      setBotPresenceStatus(client, PresenceUpdateStatus.Online);

      const embed = client.bwEmbed(
        '🟢 Busy Mode Cleared  •  Bot Set to Online',
        [
          client.brand.line,
          '<@' + interaction.user.id + '> is no longer **Busy** and bot presence is back to **Online**.',
          client.brand.line
        ].join('\\n'),
        [{ name: '🟢 Presence', value: '\`ONLINE\`', inline: true }],
        {
          author: { name: '🟢 ' + interaction.user.tag, iconURL: interaction.user.displayAvatarURL() }
        }
      );
      return interaction.reply({ embeds: [embed] });
    }

    // Channel lock / unlock / purge
    if (sub === 'lock' || sub === 'unlock') {
      if (!actor?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.reply({
          content: '🔒 You need **Manage Channels** permission to lock or unlock channels.',
          flags: MessageFlags.Ephemeral
        });
      }

      const locking = sub === 'lock';
      const reason = interaction.options.getString('reason') || (locking ? 'Channel locked by staff' : 'Channel unlocked by staff');
      await interaction.channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: locking ? false : null
      });

      await client.sendLog(
        guild,
        locking ? '🔒 Channel Locked' : '🔓 Channel Unlocked',
        '**Channel:** ' + interaction.channel + '\\n**By:** <@' + interaction.user.id + '>\\n**Reason:** ' + reason,
        locking ? client.bwTheme.silver : client.bwTheme.white
      );

      const embed = locking
        ? client.bwEmbed(
            '🔒 Channel Locked',
            [
              client.brand.line,
              'Messaging in ' + interaction.channel + ' has been locked for \`@everyone\`.',
              client.brand.line
            ].join('\\n'),
            [
              { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
              { name: '📝 Reason', value: '> ' + reason, inline: false }
            ]
          )
        : client.bwLightEmbed(
            '🔓 Channel Unlocked',
            [
              client.brand.line,
              'Messaging in ' + interaction.channel + ' is now unlocked for \`@everyone\`.',
              client.brand.line
            ].join('\\n'),
            [
              { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
              { name: '📝 Reason', value: '> ' + reason, inline: false }
            ]
          );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'purge') {
      if (!actor?.permissions?.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({
          content: '🔒 You need **Manage Messages** permission to purge messages.',
          flags: MessageFlags.Ephemeral
        });
      }

      const amount = interaction.options.getInteger('amount', true);
      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return interaction.reply({
          content: '❌ Provide a message count between \`1\` and \`100\`.',
          flags: MessageFlags.Ephemeral
        });
      }

      const deleted = await interaction.channel.bulkDelete(amount, true);
      const count = deleted.size;

      await client.sendLog(
        guild,
        '🧹 Messages Purged',
        '**Channel:** ' + interaction.channel + '\\n**Deleted:** \`' + count + '\` messages\\n**By:** <@' + interaction.user.id + '>',
        client.bwTheme.silver
      );

      const embed = client.bwLightEmbed(
        '🧹 Messages Purged',
        [
          client.brand.line,
          'Deleted **' + count + '** message(s) in ' + interaction.channel + '.',
          client.brand.line
        ].join('\\n'),
        [
          { name: '🗑️ Removed', value: '\`' + count + '\`', inline: true },
          { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true }
        ]
      );

      if (interaction.deferred || interaction.replied) {
        const msg = await interaction.channel.send({ embeds: [embed] });
        setTimeout(() => msg.delete().catch(() => {}), 4000);
        return;
      }

      const replyMsg = await interaction.reply({ embeds: [embed], fetchReply: true });
      setTimeout(() => replyMsg.delete?.().catch(() => {}), 4000);
      return;
    }

    // Staff management commands: hire, promote, demote, fire
    if (sub === 'hire' || sub === 'promote' || sub === 'demote' || sub === 'fire') {
      const isOwner = (client.envConfig?.ownerIds || []).includes(interaction.user.id);
      const canManageRoles = actor?.permissions?.has(PermissionFlagsBits.ManageRoles);
      if (!isOwner && !canManageRoles) {
        return interaction.reply({
          content: '🔒 You need **Manage Roles** permission (or bot owner access) to manage staff tiers.',
          flags: MessageFlags.Ephemeral
        });
      }

      const targetUser = interaction.options.getUser('target', true);
      const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
      if (!targetMember) {
        return interaction.reply({
          content: '❌ Could not find that user in this server.',
          flags: MessageFlags.Ephemeral
        });
      }

      const currentIdx = getMemberTierIndex(targetMember);

      if (sub === 'hire') {
        if (currentIdx >= 0) {
          return interaction.reply({
            content: '⚠️ <@' + targetUser.id + '> is already on the staff roster (**' + STAFF_TIERS[currentIdx].name + '**). Use \`,promote\` or \`,demote\`.',
            flags: MessageFlags.Ephemeral
          });
        }

        const tier1 = STAFF_TIERS[0];
        await targetMember.roles.add([tier1.roleId, STAFF_BASE_ROLE_ID]).catch((err) => {
          throw new Error('Failed to assign Trial Moderator roles: ' + err.message);
        });

        await client.sendLog(
          guild,
          '🤝 Staff Hired',
          '**Member:** <@' + targetUser.id + '>\\n**Assigned Role:** **' + tier1.name + '** + Base Staff Role\\n**By:** <@' + interaction.user.id + '>',
          client.bwTheme.white
        );

        const embed = client.bwLightEmbed(
          '🤝 Staff Hired  •  Trial Moderator',
          [
            client.brand.line,
            '<@' + targetUser.id + '> has been hired onto the **GxY Hosting** staff team.',
            client.brand.line
          ].join('\\n'),
          [
            { name: '🏷️ Tier', value: '\`Tier 1 — ' + tier1.name + '\`', inline: true },
            { name: '🎭 Roles Added', value: '<@&' + tier1.roleId + '> + <@&' + STAFF_BASE_ROLE_ID + '>', inline: true },
            { name: '👮 Hired By', value: '<@' + interaction.user.id + '>', inline: true }
          ]
        );
        return interaction.reply({ embeds: [embed] });
      }

      if (sub === 'promote') {
        if (currentIdx === -1) {
          return interaction.reply({
            content: '❌ <@' + targetUser.id + '> does not hold a staff tier yet. Use \`,hire @user\` first.',
            flags: MessageFlags.Ephemeral
          });
        }
        if (currentIdx >= STAFF_TIERS.length - 1) {
          return interaction.reply({
            content: '⚠️ <@' + targetUser.id + '> is already at the highest rank (**' + STAFF_TIERS[currentIdx].name + '**).',
            flags: MessageFlags.Ephemeral
          });
        }

        const prevTier = STAFF_TIERS[currentIdx];
        const nextTier = STAFF_TIERS[currentIdx + 1];

        await targetMember.roles.remove(prevTier.roleId).catch(() => {});
        await targetMember.roles.add([nextTier.roleId, STAFF_BASE_ROLE_ID]).catch((err) => {
          throw new Error('Failed to promote member: ' + err.message);
        });

        await client.sendLog(
          guild,
          '⬆️ Staff Promoted',
          '**Member:** <@' + targetUser.id + '>\\n**From:** ' + prevTier.name + ' → **To:** **' + nextTier.name + '**\\n**By:** <@' + interaction.user.id + '>',
          client.bwTheme.white
        );

        const embed = client.bwLightEmbed(
          '⬆️ Staff Promoted',
          [
            client.brand.line,
            '<@' + targetUser.id + '> has been promoted to **' + nextTier.name + '**.',
            client.brand.line
          ].join('\\n'),
          [
            { name: '📉 Previous Rank', value: '\`' + prevTier.name + '\`', inline: true },
            { name: '📈 New Rank', value: '\`Tier ' + nextTier.level + ' — ' + nextTier.name + '\`', inline: true },
            { name: '👮 By', value: '<@' + interaction.user.id + '>', inline: true }
          ]
        );
        return interaction.reply({ embeds: [embed] });
      }

      if (sub === 'demote') {
        if (currentIdx === -1) {
          return interaction.reply({
            content: '❌ <@' + targetUser.id + '> does not hold a staff tier.',
            flags: MessageFlags.Ephemeral
          });
        }
        if (currentIdx === 0) {
          return interaction.reply({
            content: '⚠️ <@' + targetUser.id + '> is already at **' + STAFF_TIERS[0].name + '** (Tier 1). Use \`,fire @user\` to remove staff roles.',
            flags: MessageFlags.Ephemeral
          });
        }

        const prevTier = STAFF_TIERS[currentIdx];
        const lowerTier = STAFF_TIERS[currentIdx - 1];

        await targetMember.roles.remove(prevTier.roleId).catch(() => {});
        await targetMember.roles.add([lowerTier.roleId, STAFF_BASE_ROLE_ID]).catch((err) => {
          throw new Error('Failed to demote member: ' + err.message);
        });

        await client.sendLog(
          guild,
          '⬇️ Staff Demoted',
          '**Member:** <@' + targetUser.id + '>\\n**From:** ' + prevTier.name + ' → **To:** **' + lowerTier.name + '**\\n**By:** <@' + interaction.user.id + '>',
          client.bwTheme.silver
        );

        const embed = client.bwEmbed(
          '⬇️ Staff Demoted',
          [
            client.brand.line,
            '<@' + targetUser.id + '> has been moved to **' + lowerTier.name + '**.',
            client.brand.line
          ].join('\\n'),
          [
            { name: '📈 Previous Rank', value: '\`' + prevTier.name + '\`', inline: true },
            { name: '📉 New Rank', value: '\`Tier ' + lowerTier.level + ' — ' + lowerTier.name + '\`', inline: true },
            { name: '👮 By', value: '<@' + interaction.user.id + '>', inline: true }
          ]
        );
        return interaction.reply({ embeds: [embed] });
      }

      if (sub === 'fire') {
        const removable = ALL_STAFF_ROLE_IDS.filter((id) => targetMember.roles.cache.has(id));
        if (removable.length > 0) {
          await targetMember.roles.remove(removable).catch((err) => {
            throw new Error('Failed to remove staff roles: ' + err.message);
          });
        }

        await client.sendLog(
          guild,
          '🔥 Staff Fired',
          '**Member:** <@' + targetUser.id + '>\\n**Removed Roles:** ' + (removable.length ? removable.map((id) => '<@&' + id + '>').join(', ') : 'None') + '\\n**By:** <@' + interaction.user.id + '>',
          client.bwTheme.silver
        );

        const embed = client.bwEmbed(
          '🔥 Staff Position Removed',
          [
            client.brand.line,
            'Removed staff roles from <@' + targetUser.id + '>.',
            client.brand.line
          ].join('\\n'),
          [
            { name: '👤 Member', value: '<@' + targetUser.id + '>', inline: true },
            { name: '👮 By', value: '<@' + interaction.user.id + '>', inline: true }
          ]
        );
        return interaction.reply({ embeds: [embed] });
      }
    }

    // Standard moderation: kick, ban, timeout, removetimeout, warn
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
      await targetMember.kick(reason + ' (by ' + interaction.user.tag + ')');

      await client.sendLog(
        guild,
        '👢 Member Kicked',
        '**Target:** <@' + targetUser.id + '> (\`' + targetUser.tag + '\`)\\n**Moderator:** <@' + interaction.user.id + '>\\n**Reason:** ' + reason,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '👢 Member Kicked',
        client.brand.line + '\\nRemoved **' + targetUser.tag + '** from **' + guild.name + '**.\\n' + client.brand.line,
        [
          { name: '👤 User', value: '<@' + targetUser.id + '> (\`' + targetUser.id + '\`)', inline: true },
          { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
          { name: '📝 Reason', value: '> ' + reason, inline: false }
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
      await guild.members.ban(targetUser.id, { reason: reason + ' (by ' + interaction.user.tag + ')' });

      await client.sendLog(
        guild,
        '🔨 Member Banned',
        '**Target:** <@' + targetUser.id + '> (\`' + targetUser.tag + '\`)\\n**Moderator:** <@' + interaction.user.id + '>\\n**Reason:** ' + reason,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '🔨 Member Banned',
        client.brand.line + '\\nBanned **' + targetUser.tag + '** from **' + guild.name + '**.\\n' + client.brand.line,
        [
          { name: '👤 User', value: '<@' + targetUser.id + '> (\`' + targetUser.id + '\`)', inline: true },
          { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
          { name: '📝 Reason', value: '> ' + reason, inline: false }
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
          content: '❌ Invalid duration. Use formats like \`10m\`, \`2h\`, \`1d\` (up to 28 days).',
          flags: MessageFlags.Ephemeral
        });
      }

      await targetMember.timeout(durationMs, reason + ' (by ' + interaction.user.tag + ')');
      const untilUnix = Math.floor((Date.now() + durationMs) / 1000);

      await client.sendLog(
        guild,
        '⏳ Member Timed Out',
        '**Target:** <@' + targetUser.id + '>\\n**Duration:** \`' + rawDuration + '\`\\n**Moderator:** <@' + interaction.user.id + '>\\n**Reason:** ' + reason,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '⏳ Member Timed Out',
        client.brand.line + '\\nApplied a temporary timeout to <@' + targetUser.id + '>.\\n' + client.brand.line,
        [
          { name: '⏱️ Duration', value: '\`' + rawDuration + '\`', inline: true },
          { name: '⌛ Expires', value: '<t:' + untilUnix + ':R>', inline: true },
          { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
          { name: '📝 Reason', value: '> ' + reason, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'removetimeout') {
      if (!targetMember) {
        return interaction.reply({ content: '❌ Member not found in this server.', flags: MessageFlags.Ephemeral });
      }
      await targetMember.timeout(null, reason + ' (by ' + interaction.user.tag + ')');

      await client.sendLog(
        guild,
        '🔓 Timeout Removed',
        '**Target:** <@' + targetUser.id + '>\\n**Moderator:** <@' + interaction.user.id + '>\\n**Reason:** ' + reason,
        client.bwTheme.white
      );

      const embed = client.bwLightEmbed(
        '🔓 Timeout Removed',
        client.brand.line + '\\nCleared active timeout for <@' + targetUser.id + '>.\\n' + client.brand.line,
        [
          { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
          { name: '📝 Reason', value: '> ' + reason, inline: false }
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
        '**Target:** <@' + targetUser.id + '> (Total Warns: \`' + warnCount + '\`)\\n**Moderator:** <@' + interaction.user.id + '>\\n**Reason:** ' + reason,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '⚠️ Official Warning Issued',
        client.brand.line + '\\n<@' + targetUser.id + '> has received a formal warning.\\n' + client.brand.line,
        [
          { name: '🔢 Total Warnings', value: '\`#' + warnCount + '\`', inline: true },
          { name: '🛡️ Moderator', value: '<@' + interaction.user.id + '>', inline: true },
          { name: '📝 Reason', value: '> ' + reason, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }
  }
};
`
);

writeFileSafe(
  'events/messageCreate.js',
  `const { Events, PermissionFlagsBits } = require('discord.js');
const { GuildConfig, UserStatus } = require('../utils/models');
const { buildInvitesEmbed, buildMemberCountEmbed } = require('../commands/utility/stats');

const DEFAULT_PREFIX = ',';

function mockPrefixInteraction(message, subcommandName = null, optionsMap = {}) {
  return {
    guild: message.guild,
    guildId: message.guild.id,
    channel: message.channel,
    user: message.author,
    member: message.member,
    memberPermissions: message.member?.permissions,
    client: message.client,
    deferred: false,
    replied: false,
    options: {
      getSubcommand: () => subcommandName,
      getString: (name) => optionsMap[name] ?? null,
      getInteger: (name) => {
        const val = optionsMap[name];
        const parsed = Number.parseInt(val, 10);
        return Number.isNaN(parsed) ? null : parsed;
      },
      getUser: (name) => optionsMap[name] ?? null,
      getChannel: (name) => optionsMap[name] ?? null,
      getRole: (name) => optionsMap[name] ?? null
    },
    reply: async (payload) => {
      const cleanPayload = typeof payload === 'string' ? { content: payload } : { ...payload };
      delete cleanPayload.flags;
      return message.reply(cleanPayload);
    },
    deferReply: async () => {},
    editReply: async (payload) => {
      const cleanPayload = typeof payload === 'string' ? { content: payload } : { ...payload };
      delete cleanPayload.flags;
      return message.reply(cleanPayload);
    },
    followUp: async (payload) => {
      const cleanPayload = typeof payload === 'string' ? { content: payload } : { ...payload };
      delete cleanPayload.flags;
      return message.reply(cleanPayload);
    }
  };
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    if (!message.guild || message.author.bot) return;

    const cfg = await GuildConfig.findOne({ guildId: message.guild.id }).lean().catch(() => null);
    const prefix = cfg?.prefix || client.defaultPrefix || DEFAULT_PREFIX;

    const authorStatus = await UserStatus.findOne({
      guildId: message.guild.id,
      userId: message.author.id
    }).catch(() => null);

    if (authorStatus?.afkReason && !message.content.startsWith(prefix + 'afk')) {
      const since = authorStatus.afkSince;
      authorStatus.afkReason = null;
      authorStatus.afkSince = null;
      await authorStatus.save().catch(() => {});

      const backEmbed = client.bwLightEmbed(
        '✨ Welcome Back',
        client.brand.line + '\\n<@' + message.author.id + '> is no longer **AFK**.\\n' + client.brand.line,
        since ? [{ name: '⏱️ Away Since', value: '<t:' + Math.floor(since / 1000) + ':R>', inline: true }] : []
      );
      await message.reply({ embeds: [backEmbed] }).catch(() => {});
    }

    if (message.mentions.users.size > 0) {
      for (const [, mentionedUser] of message.mentions.users) {
        if (mentionedUser.bot || mentionedUser.id === message.author.id) continue;
        const st = await UserStatus.findOne({
          guildId: message.guild.id,
          userId: mentionedUser.id
        }).lean().catch(() => null);

        if (st?.afkReason) {
          const notice = client.bwEmbed(
            '💤 ' + mentionedUser.username + ' is AFK',
            client.brand.line + '\\n> ' + st.afkReason + '\\n' + client.brand.line,
            st.afkSince ? [{ name: '⏱️ Since', value: '<t:' + Math.floor(st.afkSince / 1000) + ':R>', inline: true }] : []
          );
          await message.reply({ embeds: [notice] }).catch(() => {});
        } else if (st?.busyReason) {
          const notice = client.bwLightEmbed(
            '🔴 ' + mentionedUser.username + ' is Busy',
            client.brand.line + '\\n> ' + st.busyReason + '\\n' + client.brand.line,
            st.busySince ? [{ name: '⏱️ Since', value: '<t:' + Math.floor(st.busySince / 1000) + ':R>', inline: true }] : []
          );
          await message.reply({ embeds: [notice] }).catch(() => {});
        }
      }
    }

    if (!message.content.startsWith(prefix)) return;

    const args = message.content.slice(prefix.length).trim().split(/\\s+/).filter(Boolean);
    if (!args.length) return;

    const cmdName = args.shift().toLowerCase();
    const modCmd = client.commands.get('mod');

    try {
      if (cmdName === 'help' || cmdName === 'h') {
        const embed = client.bwEmbed(
          '⚡ GxY Hosting || Utility  —  Command Deck',
          client.brand.line + '\\nPrefix: \`' + prefix + '\`  •  Slash commands (\`/\`) also active\\n' + client.brand.line,
          [
            {
              name: '📊 Stats & Info',
              value: [
                '• \`' + prefix + 'i\` / \`' + prefix + 'invites [@user]\` — Check invites',
                '• \`' + prefix + 'mc\` / \`' + prefix + 'membercount\` — Member count',
                '• \`' + prefix + 'ping\` • \`' + prefix + 'serverinfo\` • \`' + prefix + 'userinfo [@user]\`'
              ].join('\\n'),
              inline: false
            },
            {
              name: '💤 Status & Utility',
              value: [
                '• \`' + prefix + 'afk [reason]\` • \`' + prefix + 'busy [reason]\` (DND) • \`' + prefix + 'unbusy\`',
                '• \`' + prefix + 'plans\` • \`' + prefix + 'warranty check <id>\`'
              ].join('\\n'),
              inline: false
            },
            {
              name: '🛡️ Moderation & Channel',
              value: [
                '• \`' + prefix + 'l\` / \`' + prefix + 'lock [reason]\` • \`' + prefix + 'ul\` / \`' + prefix + 'unlock [reason]\`',
                '• \`' + prefix + 'pg <1-100>\` / \`' + prefix + 'purge <1-100>\`',
                '• \`' + prefix + 'warn @user <reason>\` • \`' + prefix + 'timeout @user <10m|1h|1d> [reason]\`',
                '• \`' + prefix + 'removetimeout @user\` • \`' + prefix + 'kick @user\` • \`' + prefix + 'ban @user\`'
              ].join('\\n'),
              inline: false
            },
            {
              name: '👔 Staff Hierarchy & Admin',
              value: [
                '• \`' + prefix + 'hire @user\` • \`' + prefix + 'promote @user\` • \`' + prefix + 'demote @user\` • \`' + prefix + 'fire @user\`',
                '• \`' + prefix + 'setprefix <symbol>\` (Admin)'
              ].join('\\n'),
              inline: false
            }
          ],
          { author: { name: '📖 COMMAND INDEX  •  GxY Hosting || Utility' } }
        );
        return message.reply({ embeds: [embed] });
      }

      if (cmdName === 'i' || cmdName === 'invites') {
        const target = message.mentions.users.first() || message.author;
        const embed = await buildInvitesEmbed(message.guild, target, client);
        return message.reply({ embeds: [embed] });
      }

      if (cmdName === 'mc' || cmdName === 'membercount') {
        const embed = await buildMemberCountEmbed(message.guild, client);
        return message.reply({ embeds: [embed] });
      }

      if (cmdName === 'l' || cmdName === 'lock') {
        if (!modCmd) return;
        const reason = args.join(' ') || null;
        return modCmd.execute(mockPrefixInteraction(message, 'lock', { reason }), client);
      }

      if (cmdName === 'ul' || cmdName === 'unlock') {
        if (!modCmd) return;
        const reason = args.join(' ') || null;
        return modCmd.execute(mockPrefixInteraction(message, 'unlock', { reason }), client);
      }

      if (cmdName === 'pg' || cmdName === 'purge') {
        if (!modCmd) return;
        const amount = Number.parseInt(args[0], 10);
        if (!amount || amount < 1 || amount > 100) {
          return message.reply('❌ Usage: \`' + prefix + cmdName + ' <1-100>\`');
        }
        await message.delete().catch(() => {});
        return modCmd.execute(mockPrefixInteraction(message, 'purge', { amount }), client);
      }

      if (cmdName === 'hire' || cmdName === 'promote' || cmdName === 'demote' || cmdName === 'fire') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        if (!target) {
          return message.reply('❌ Mention a user: \`' + prefix + cmdName + ' @user\`');
        }
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { target }), client);
      }

      if (cmdName === 'setprefix') {
        if (!message.member?.permissions?.has(PermissionFlagsBits.ManageGuild)) {
          return message.reply('🔒 You need **Manage Server** permission to change the prefix.');
        }
        const nextPrefix = args[0];
        if (!nextPrefix || nextPrefix.length > 5) {
          return message.reply('❌ Usage: `' + prefix + 'setprefix <1-5 chars>` (default: \`,\`).');
        }
        await GuildConfig.findOneAndUpdate(
          { guildId: message.guild.id },
          { $set: { prefix: nextPrefix } },
          { upsert: true }
        );
        return message.reply({
          embeds: [
            client.bwLightEmbed(
              '⚙️ Prefix Updated',
              client.brand.line + '\\nServer command prefix is now \`' + nextPrefix + '\`.\\n' + client.brand.line
            )
          ]
        });
      }

      if (cmdName === 'afk' || cmdName === 'busy') {
        if (!modCmd) return;
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { reason: args.join(' ') || null }), client);
      }

      if (cmdName === 'unbusy') {
        if (!modCmd) return;
        return modCmd.execute(mockPrefixInteraction(message, 'unbusy'), client);
      }

      if (cmdName === 'kick' || cmdName === 'ban' || cmdName === 'removetimeout') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const reason = args.filter((a) => !/^<@!?\\d+$/.test(a)).join(' ') || null;
        if (!target) {
          return message.reply('❌ Mention a user: `' + prefix + cmdName + ' @user [reason]`');
        }
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { target, reason }), client);
      }

      if (cmdName === 'timeout') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const restArgs = args.filter((a) => !/^<@!?\\d+$/.test(a));
        const duration = restArgs.shift() || null;
        const reason = restArgs.join(' ') || null;
        if (!target || !duration) {
          return message.reply('❌ Usage: `' + prefix + 'timeout @user <10m|1h|1d> [reason]`');
        }
        return modCmd.execute(
          mockPrefixInteraction(message, 'timeout', { target, duration, reason }),
          client
        );
      }

      if (cmdName === 'warn') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const reason = args.filter((a) => !/^<@!?\\d+$/.test(a)).join(' ') || null;
        if (!target || !reason) {
          return message.reply('❌ Usage: `' + prefix + 'warn @user <reason>`');
        }
        return modCmd.execute(mockPrefixInteraction(message, 'warn', { target, reason }), client);
      }

      if (cmdName === 'ping' || cmdName === 'serverinfo' || cmdName === 'userinfo') {
        const utilCmd = client.commands.get('utility');
        if (!utilCmd) return;
        const targetUser = cmdName === 'userinfo' ? message.mentions.users.first() || message.author : null;
        return utilCmd.execute(mockPrefixInteraction(message, cmdName, { target: targetUser }), client);
      }

      if (cmdName === 'plans') {
        const plansCmd = client.commands.get('plans');
        if (!plansCmd) return;
        return plansCmd.execute(mockPrefixInteraction(message), client);
      }

      if (cmdName === 'warranty') {
        const warrantyCmd = client.commands.get('warranty');
        if (!warrantyCmd) return;
        const sub = (args[0] || '').toLowerCase();
        if (sub === 'check' && args[1]) {
          return warrantyCmd.execute(mockPrefixInteraction(message, 'check', { id: args[1] }), client);
        }
        if (args[0] && sub !== 'issue' && sub !== 'extend') {
          return warrantyCmd.execute(mockPrefixInteraction(message, 'check', { id: args[0] }), client);
        }
        return message.reply('ℹ️ Usage: `' + prefix + 'warranty check <order-id>`');
      }
    } catch (err) {
      console.error('Prefix command error:', err);
      return message.reply('❌ Error: `' + (err.message || 'Command failed') + '`').catch(() => {});
    }
  }
};
`
);

console.log('Done updating lock/unlock, purge, DND busy mode, and 8-tier staff commands.');
