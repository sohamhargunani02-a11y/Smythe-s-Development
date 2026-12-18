const { SlashCommandBuilder } = require('discord.js');
const { InviteStat } = require('../../utils/models');

async function buildInvitesEmbed(guild, targetUser, client) {
  let stat = await InviteStat.findOne({ guildId: guild.id, userId: targetUser.id }).lean().catch(() => null);

  // Sync live invite uses from current guild invites if no DB record yet
  if (!stat && guild.invites) {
    const liveInvites = await guild.invites.fetch().catch(() => null);
    if (liveInvites) {
      let liveUses = 0;
      for (const inv of liveInvites.values()) {
        if (inv.inviter?.id === targetUser.id) liveUses += inv.uses || 0;
      }
      stat = { total: liveUses, regular: liveUses, leaves: 0, invitedBy: null };
    }
  }

  const total = stat?.total || 0;
  const regular = stat?.regular || 0;
  const leaves = stat?.leaves || 0;
  const net = Math.max(0, regular - leaves);

  return client.bwLightEmbed(
    `📨 Invite Tracker  •  ${targetUser.username}`,
    [
      `${client.brand.line}`,
      `Invite analytics for <@${targetUser.id}> in **${guild.name}**.`,
      `${client.brand.line}`
    ].join('\n'),
    [
      { name: '✨ Total Invites', value: `\`${total}\``, inline: true },
      { name: '✅ Active / Net', value: `\`${net}\``, inline: true },
      { name: '🚪 Left Server', value: `\`${leaves}\``, inline: true },
      {
        name: '🔗 Invited By',
        value: stat?.invitedBy ? `<@${stat.invitedBy}>` : '`Unknown / Vanity`',
        inline: true
      },
      { name: '👤 User ID', value: `\`${targetUser.id}\``, inline: true }
    ],
    {
      author: { name: '📊 INVITE ANALYTICS  •  GxY Hosting || Utility' },
      thumbnail: targetUser.displayAvatarURL({ dynamic: true })
    }
  );
}

async function buildMemberCountEmbed(guild, client) {
  await guild.members.fetch().catch(() => {});
  const total = guild.memberCount;
  const bots = guild.members.cache.filter((m) => m.user.bot).size;
  const humans = Math.max(0, total - bots);
  const online = guild.members.cache.filter(
    (m) => m.presence?.status && m.presence.status !== 'offline'
  ).size;

  return client.bwEmbed(
    `👥 Member Count  •  ${guild.name}`,
    [
      `${client.brand.line}`,
      `Live population breakdown for **${guild.name}**.`,
      `${client.brand.line}`
    ].join('\n'),
    [
      { name: '🌐 Total Members', value: `\`${total}\``, inline: true },
      { name: '🧑 Humans', value: `\`${humans}\``, inline: true },
      { name: '🤖 Bots', value: `\`${bots}\``, inline: true },
      { name: '🟢 Seen Online', value: `\`${online}\``, inline: true },
      { name: '👑 Owner', value: `<@${guild.ownerId}>`, inline: true },
      { name: '🆔 Server ID', value: `\`${guild.id}\``, inline: true }
    ],
    {
      author: { name: '📈 SERVER CENSUS  •  GxY Hosting || Utility' },
      thumbnail: guild.iconURL({ dynamic: true })
    }
  );
}

module.exports = {
  buildInvitesEmbed,
  buildMemberCountEmbed,
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Check invite stats or server member count')
    .addSubcommand((s) =>
      s
        .setName('invites')
        .setDescription('Check how many members a user has invited')
        .addUserOption((o) => o.setName('target').setDescription('User to inspect'))
    )
    .addSubcommand((s) =>
      s.setName('membercount').setDescription('View total humans, bots, and members in the server')
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'invites') {
      const target = interaction.options.getUser('target') || interaction.user;
      const embed = await buildInvitesEmbed(interaction.guild, target, client);
      return interaction.reply({ embeds: [embed] });
    }
    const embed = await buildMemberCountEmbed(interaction.guild, client);
    return interaction.reply({ embeds: [embed] });
  }
};
