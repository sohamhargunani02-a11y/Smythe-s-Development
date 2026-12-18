const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags
} = require('discord.js');

function buildTicketRows() {
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_open_order')
      .setLabel('Order Hosting')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🛒'),
    new ButtonBuilder()
      .setCustomId('ticket_open_support')
      .setLabel('Technical Support')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🛠️'),
    new ButtonBuilder()
      .setCustomId('ticket_open_billing')
      .setLabel('Billing & Renewal')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('💳')
  );

  return [row1];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticketpanel')
    .setDescription('Post the official GxY Hosting Order & Support panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Channel to send the panel to')
        .addChannelTypes(ChannelType.GuildText)
    ),

  async execute(source, argsOrClient, maybeClient) {
    const isSlash =
      source &&
      typeof source.isChatInputCommand === 'function' &&
      source.isChatInputCommand();

    const client = isSlash
      ? argsOrClient || source.client
      : maybeClient || source?.client;

    const guild = source?.guild;
    if (!guild) return;

    const member = isSlash
      ? source.member && typeof source.member.permissions !== 'undefined'
        ? source.member
        : await guild.members.fetch(source.user.id).catch(() => null)
      : source.member ||
        (await guild.members.fetch(source.author.id).catch(() => null));

    if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) {
      const denyMsg = '❌ You need **Manage Server** permission to post the ticket panel.';
      if (isSlash) {
        return source.reply({ content: denyMsg, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      return source.reply(denyMsg).catch(() => {});
    }

    let target = source.channel;

    if (isSlash) {
      target = source.options?.getChannel?.('channel') || source.channel;
    } else {
      const args = Array.isArray(argsOrClient) ? argsOrClient : [];
      const mentioned = source.mentions?.channels?.first();
      if (mentioned) {
        target = mentioned;
      } else if (args[0] && /^\d{17,20}$/.test(args[0])) {
        const fetched = await guild.channels.fetch(args[0]).catch(() => null);
        if (fetched) target = fetched;
      }
    }

    if (!target || typeof target.send !== 'function') {
      const errMsg = '❌ Could not find a valid text channel to post the ticket panel.';
      if (isSlash) {
        return source.reply({ content: errMsg, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      return source.reply(errMsg).catch(() => {});
    }

    const line = client?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';
    const fields = [
      {
        name: '🛒 Order Hosting',
        value: 'Purchase Discord bot or web hosting plans and get setup assistance.',
        inline: false
      },
      {
        name: '🛠️ Technical Support',
        value: 'Get help with bot errors, deployment, configuration, or server issues.',
        inline: false
      },
      {
        name: '💳 Billing & Renewal',
        value: 'Ask about renewals, upgrades, invoices, or warranty checks.',
        inline: false
      }
    ];

    const embed =
      typeof client?.bwEmbed === 'function'
        ? client.bwEmbed(
            '🎫 GxY Hosting  —  Client & Support Desk',
            [
              line,
              'Select a service below to open a private 1-on-1 ticket with our team.',
              line
            ].join('\n'),
            fields
          )
        : {
            color: 0xff85a1,
            title: '🎫 GxY Hosting  —  Client & Support Desk',
            description: [
              line,
              'Select a service below to open a private 1-on-1 ticket with our team.',
              line
            ].join('\n'),
            fields,
            timestamp: new Date().toISOString()
          };

    await target.send({
      embeds: [embed],
      components: buildTicketRows()
    });

    const confirmMsg = `✅ Ticket panel posted in ${target}.`;
    if (isSlash) {
      return source.reply({ content: confirmMsg, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
    return source.reply(confirmMsg).catch(() => {});
  }
};