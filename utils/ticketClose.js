const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { GuildConfig } = require('./models');

async function buildTranscriptFile(channel, limit = 500) {
  const messages = [];
  let beforeId;

  while (messages.length < limit) {
    const opts = { limit: 100 };
    if (beforeId) opts.before = beforeId;

    const batch = await channel.messages.fetch(opts).catch(() => null);
    if (!batch || !batch.size) break;

    messages.push(...batch.values());
    beforeId = batch.last().id;
    if (batch.size < 100) break;
  }

  messages.reverse();

  const header = [
    '========================================',
    'GxY HOSTING || UTILITY — TICKET TRANSCRIPT',
    `Server: ${channel.guild.name} (${channel.guild.id})`,
    `Channel: #${channel.name} (${channel.id})`,
    `Exported At: ${new Date().toISOString()}`,
    `Messages: ${messages.length}`,
    '========================================',
    ''
  ];

  const body = messages.map((msg) => {
    const timeStr = msg.createdAt.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const text = msg.cleanContent || (msg.embeds.length ? '[Embed]' : '');
    const files = msg.attachments.size
      ? ` [Attachments: ${msg.attachments.map((a) => a.url).join(', ')}]`
      : '';
    return `[${timeStr}] ${msg.author?.tag || msg.author?.username || 'Unknown'}: ${text}${files}`;
  });

  const content = [...header, ...body].join('\n');
  return new AttachmentBuilder(Buffer.from(content, 'utf8'), {
    name: `transcript-${channel.name}.txt`
  });
}

function buildTicketClosedEmbed({
  guildName,
  guildIconUrl,
  openTimestamp,
  panelName = 'Support',
  ticketName,
  closedById,
  closeTimestamp,
  closeReason = 'No further action required.'
}) {
  return new EmbedBuilder()
    .setColor('#2B82FF')
    .setTitle('Ticket Closed')
    .setDescription(
      [
        `Your ticket has been closed in **${guildName}**!`,
        '',
        '**Ticket Information**',
        `• **Open Date:** <t:${openTimestamp}:f>`,
        `• **Panel Name:** ${panelName}`,
        `• **Ticket Name:** ${ticketName}`,
        '',
        '**Close Information**',
        `• **Closed By:** <@${closedById}>`,
        `• **Close Date:** <t:${closeTimestamp}:f>`,
        `• **Close Reason:** ${closeReason}`,
        '',
        '*If you have any further questions or concerns, feel free to open a new ticket.*'
      ].join('\n')
    )
    .setFooter({
      text: 'GxY Hosting || Utility',
      iconURL: guildIconUrl || undefined
    });
}

function extractOpenerIdFromTopic(topic) {
  if (!topic || typeof topic !== 'string') return null;
  const match = topic.match(/\((\d{17,20})\)/);
  return match ? match[1] : null;
}

async function resolveLogChannelId(guild, client) {
  try {
    const cfg = await GuildConfig.findOne({ guildId: guild.id }).lean();
    if (cfg?.ticketLogChannelId) return cfg.ticketLogChannelId;
    if (cfg?.logChannelId) return cfg.logChannelId;
  } catch {
    // fallback to env/client
  }
  return (
    client?.envConfig?.ticketLogChannelId ||
    client?.envConfig?.logChannelId ||
    process.env.TICKET_LOG_CHANNEL_ID ||
    process.env.LOG_CHANNEL_ID ||
    null
  );
}

async function handleTicketCloseDelivery({
  client,
  channel,
  ticketInfo = {},
  closedById,
  closeReason = 'No further action required.'
}) {
  const openerId = ticketInfo.ownerId || extractOpenerIdFromTopic(channel.topic);
  const openTimestamp = Math.floor(
    (ticketInfo.openedAt || channel.createdTimestamp || Date.now()) / 1000
  );
  const closeTimestamp = Math.floor(Date.now() / 1000);
  const panelName = ticketInfo.type || 'Support';

  const embed = buildTicketClosedEmbed({
    guildName: channel.guild.name,
    guildIconUrl: channel.guild.iconURL({ dynamic: true }),
    openTimestamp,
    panelName,
    ticketName: channel.name,
    closedById,
    closeTimestamp,
    closeReason
  });

  const openerTranscript = await buildTranscriptFile(channel);
  const logTranscript = await buildTranscriptFile(channel);

  if (openerId) {
    try {
      const openerUser = await client.users.fetch(openerId);
      await openerUser.send({
        embeds: [embed],
        files: [openerTranscript]
      });
    } catch {
      console.warn(`[Ticket Close]: Could not DM opener (${openerId}).`);
    }
  }

  const logChannelId = await resolveLogChannelId(channel.guild, client);
  if (logChannelId) {
    try {
      const logChannel = await channel.guild.channels.fetch(logChannelId);
      if (logChannel && typeof logChannel.send === 'function') {
        await logChannel.send({
          embeds: [embed],
          files: [logTranscript]
        });
      }
    } catch (err) {
      console.error('[Ticket Close]: Failed to send ticket log:', err.message);
    }
  }
}

module.exports = {
  buildTranscriptFile,
  buildTicketClosedEmbed,
  handleTicketCloseDelivery
};