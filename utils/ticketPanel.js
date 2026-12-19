const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');

const PANEL_COLOR = 0x7c3aed;

const TICKET_TYPES = {
  general: {
    customId: 'ticket_general_support',
    label: 'General Support',
    emoji: '\u{1F4AC}',
    prefix: 'support',
    title: 'General Support',
    description: 'Ask questions, get help, or speak with staff.',
  },
  appeal: {
    customId: 'ticket_appeal_ban_mute',
    label: 'Appeal Ban / Mutes',
    emoji: '\u2696',
    prefix: 'appeal',
    title: 'Appeal Ban / Mutes',
    description: 'Submit a ban or mute appeal with your details and context.',
  },
  rewards: {
    customId: 'ticket_claim_rewards',
    label: 'Claim Rewards',
    emoji: '\u{1F381}',
    prefix: 'rewards',
    title: 'Claim Rewards',
    description: 'Claim giveaway prizes, event rewards, or perks.',
  },
};

function buildTicketPanelEmbed(client) {
  const embed = new EmbedBuilder()
    .setColor(PANEL_COLOR)
    .setTitle('Support & Rewards Panel')
    .setDescription(
      [
        '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501',
        'Select a category below to open a ticket.',
        '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501',
        '',
        '\u2022 Explain your request clearly in one message.',
        '\u2022 Do not ping staff repeatedly inside tickets.',
        '\u2022 Keep appeals honest and include relevant IDs.',
      ].join('\n')
    )
    .setFooter({ text: 'Powered By GxY Hosting' });

  if (client?.user?.displayAvatarURL) {
    embed.setThumbnail(client.user.displayAvatarURL({ size: 256 }));
  }
  return embed;
}

function buildTicketPanelRows() {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(TICKET_TYPES.general.customId)
      .setLabel(TICKET_TYPES.general.label)
      .setEmoji(TICKET_TYPES.general.emoji)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(TICKET_TYPES.appeal.customId)
      .setLabel(TICKET_TYPES.appeal.label)
      .setEmoji(TICKET_TYPES.appeal.emoji)
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(TICKET_TYPES.rewards.customId)
      .setLabel(TICKET_TYPES.rewards.label)
      .setEmoji(TICKET_TYPES.rewards.emoji)
      .setStyle(ButtonStyle.Success)
  );
  return [row];
}

async function handleTicketButton(interaction) {
  const config = Object.values(TICKET_TYPES).find((t) => t.customId === interaction.customId);
  if (!config) return false;

  const guild = interaction.guild;
  const member = interaction.member;
  if (!guild || !member) return true;

  const safeName = `${config.prefix}-${member.user.username.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16) || member.user.id}`;
  const existing = guild.channels.cache.find(
    (ch) => ch.type === ChannelType.GuildText && ch.topic === `ticket:${interaction.user.id}:${config.prefix}`
  );

  if (existing) {
    await interaction.reply({ content: `You already have an open ticket: ${existing}`, ephemeral: true });
    return true;
  }

  const channel = await guild.channels.create({
    name: safeName,
    type: ChannelType.GuildText,
    topic: `ticket:${interaction.user.id}:${config.prefix}`,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: interaction.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
        ],
      },
      {
        id: interaction.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
    ],
  });

  const ticketEmbed = new EmbedBuilder()
    .setColor(PANEL_COLOR)
    .setTitle(`${config.emoji} ${config.title}`)
    .setDescription(`Welcome ${interaction.user}. ${config.description}\n\nA staff member will be with you shortly.`)
    .setFooter({ text: 'Powered By GxY Hosting' });

  await channel.send({ content: `${interaction.user}`, embeds: [ticketEmbed] });
  await interaction.reply({ content: `Ticket created: ${channel}`, ephemeral: true });
  return true;
}

module.exports = {
  TICKET_TYPES,
  buildTicketPanelEmbed,
  buildTicketPanelRows,
  handleTicketButton,
};
