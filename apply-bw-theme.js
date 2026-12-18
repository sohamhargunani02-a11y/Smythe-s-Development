const fs = require('fs');
const path = require('path');

function writeFileSafe(relPath, content) {
  const fullPath = path.join(__dirname, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, { encoding: 'utf8' });
  console.log(`✅ Updated ${relPath}`);
}

// 1. index.js with top-level black & white embed helpers (no utils/embed.js needed)
writeFileSafe(
  'index.js',
  `require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const {
  Client,
  Collection,
  GatewayIntentBits,
  REST,
  Routes,
  ActivityType,
  EmbedBuilder
} = require('discord.js');
const mongoose = require('mongoose');

const BW_THEME = {
  black: '#111214',
  white: '#F8F9FA',
  silver: '#D0D5DD',
  footer: 'GxY Hosting || Utility • Website & Discord Bot Hosting'
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.commands = new Collection();
client.defaultPrefix = ',';
client.bwTheme = BW_THEME;

client.brand = {
  name: 'GxY Hosting || Utility',
  black: BW_THEME.black,
  white: BW_THEME.white,
  silver: BW_THEME.silver,
  color: BW_THEME.black,
  accent: BW_THEME.white,
  footer: BW_THEME.footer
};

// Top-level black & white embed helpers
client.embed = function ({
  variant = 'dark',
  color,
  author,
  title,
  description,
  fields = [],
  thumbnail,
  image,
  footerText,
  timestamp = true
} = {}) {
  const resolvedColor =
    color || (variant === 'light' ? client.brand.white : client.brand.black);

  const embed = new EmbedBuilder()
    .setColor(resolvedColor)
    .setFooter({
      text: footerText || client.brand.footer,
      iconURL: client.user?.displayAvatarURL?.() || undefined
    });

  if (author) embed.setAuthor(author);
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (image) embed.setImage(image);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  if (timestamp) embed.setTimestamp();

  return embed;
};

client.bwEmbed = function (title, description, fields = [], extra = {}) {
  return client.embed({
    variant: 'dark',
    title,
    description,
    fields,
    ...extra
  });
};

client.bwLightEmbed = function (title, description, fields = [], extra = {}) {
  return client.embed({
    variant: 'light',
    title,
    description,
    fields,
    ...extra
  });
};

client.envConfig = {
  token: process.env.TOKEN || process.env.DISCORD_TOKEN,
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI,
  ownerIds: (process.env.OWNER_ID || process.env.OWNER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
  logsChannelId: process.env.LOGS_CHANNEL_ID || null,
  reviewsChannelId: process.env.REVIEWS_CHANNEL_ID || null,
  transcriptsChannelId: process.env.TRANSCRIPTS_CHANNEL_ID || null,
  catOrdersId: process.env.CAT_ORDERS_ID || null,
  catUpdatesId: process.env.CAT_UPDATES_ID || null,
  catSupportId: process.env.CAT_SUPPORT_ID || null,
  staffRoleId: process.env.STAFF_ROLE_ID || null,
  memberRoleId: process.env.MEMBER_ROLE_ID || null,
  verifiedClientRoleId: process.env.VERIFIED_CLIENT_ROLE_ID || null,
  activeWarrantyRoleId: process.env.ACTIVE_WARRANTY_ROLE_ID || null
};

client.sendLog = async function (guild, title, description, color = BW_THEME.white) {
  try {
    const channelId = client.envConfig.logsChannelId;
    if (!channelId) return;

    const ch =
      guild?.channels?.cache?.get(channelId) ||
      (await client.channels.fetch(channelId).catch(() => null));
    if (!ch || typeof ch.send !== 'function') return;

    const embed = client.bwEmbed(title, description, [], { color });
    await ch.send({ embeds: [embed] });
  } catch (err) {
    console.error('Log send error:', err.message);
  }
};

const port = Number(process.env.PORT) || 10000;
http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('GxY Hosting || Utility is online!');
  })
  .listen(port, () => {
    console.log(\`🌐 Keep-alive server listening on port \${port}\`);
  });

function loadCommands(dir) {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) return;

  for (const entry of fs.readdirSync(fullPath, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      loadCommands(rel);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      const cmd = require(path.join(__dirname, rel));
      if (cmd?.data?.name && typeof cmd.execute === 'function') {
        client.commands.set(cmd.data.name, cmd);
      }
    }
  }
}

function loadEvents(dir) {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) return;

  for (const file of fs.readdirSync(fullPath).filter((f) => f.endsWith('.js'))) {
    const event = require(path.join(__dirname, dir, file));
    if (!event?.name || typeof event.execute !== 'function') continue;

    if (event.once) {
      client.once(event.name, (...args) => event.execute(...args, client));
    } else {
      client.on(event.name, (...args) => event.execute(...args, client));
    }
  }
}

async function syncSlashCommands(appId) {
  if (process.env.SYNC_COMMANDS === 'false') {
    console.log(\`⏭️ Skipping command sync (\${client.commands.size} commands loaded)\`);
    return;
  }

  const token = client.envConfig.token;
  const clientId = process.env.CLIENT_ID || appId;
  if (!token || !clientId) {
    console.warn('⚠️ Missing TOKEN or CLIENT_ID for command sync');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(token);
  const body = [...client.commands.values()].map((c) => c.data.toJSON());
  await rest.put(Routes.applicationCommands(clientId), { body });
  console.log(\`✅ Synced \${body.length} global slash commands for GxY Hosting || Utility\`);
}

async function start() {
  try {
    if (!client.envConfig.mongoUri) {
      throw new Error('Missing MONGO_URI in environment');
    }
    if (!client.envConfig.token) {
      throw new Error('Missing TOKEN in environment');
    }

    await mongoose.connect(client.envConfig.mongoUri, {
      serverSelectionTimeoutMS: 10000
    });
    console.log('✅ Connected to MongoDB');

    loadCommands('commands');
    loadEvents('events');

    client.once('ready', async () => {
      console.log(\`🚀 Logged in as \${client.user.tag} (Prefix: \${client.defaultPrefix})\`);
      client.user.setPresence({
        activities: [
          {
            name: \`GxY Hosting || Utility | \${client.defaultPrefix}help\`,
            type: ActivityType.Watching
          }
        ],
        status: 'online'
      });

      await syncSlashCommands(client.user.id).catch((err) => {
        console.error('Slash sync error:', err.message);
      });
    });

    await client.login(client.envConfig.token);
  } catch (err) {
    console.error('❌ Startup failure:', err);
    process.exit(1);
  }
}

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

start();
`
);

// 2. commands/business/plans.js
writeFileSafe(
  'commands/business/plans.js',
  `const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require('discord.js');
const { createTicketChannel } = require('../tickets/ticketpanel');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('plans')
    .setDescription('View GxY Hosting plans for Website Hosting, Bot Hosting & Custom Bots'),

  async execute(interaction, client) {
    const embed = client.bwLightEmbed(
      '▢ GxY Hosting — Plans & Services',
      'Clean black-and-white service overview with direct order routing.',
      [
        {
          name: '▢ Custom Discord Bots',
          value:
            '• **Starter:** Tickets, welcome, moderation & custom commands\\n' +
            '• **Studio:** MongoDB persistence, economy, leveling, music & panels\\n' +
            '• **Coverage:** Full setup + **4-Month Warranty**',
          inline: false
        },
        {
          name: '▢ 24/7 Bot Hosting',
          value: '• Node.js & Python\\n• Auto-restart & uptime\\n• MongoDB ready',
          inline: true
        },
        {
          name: '▢ Website Hosting',
          value: '• Custom domain & SSL\\n• Fast global delivery\\n• Portfolios & stores',
          inline: true
        }
      ],
      {
        author: {
          name: 'GxY Hosting || Utility • Official Plans',
          iconURL: client.user.displayAvatarURL()
        }
      }
    );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('gxy_plans_order_bot')
        .setLabel('Order Custom Bot')
        .setEmoji('🤖')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('gxy_plans_order_host')
        .setLabel('Order Hosting')
        .setEmoji('⚡')
        .setStyle(ButtonStyle.Success)
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },

  async handleComponent(interaction, client) {
    if (!interaction.isButton()) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const typeKey =
      interaction.customId === 'gxy_plans_order_bot' ? 'custom_bot' : 'bot_hosting';
    const { channel, alreadyOpen } = await createTicketChannel(
      interaction.guild,
      interaction.user,
      typeKey,
      client
    );

    return interaction.editReply({
      content: alreadyOpen
        ? \`⚠️ You already have an active order ticket: \${channel}\`
        : \`✅ Order ticket created: \${channel}\`
    });
  }
};
`
);

// 3. commands/tickets/ticketpanel.js
writeFileSafe(
  'commands/tickets/ticketpanel.js',
  `const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  MessageFlags
} = require('discord.js');
const { GuildConfig } = require('../../utils/models');

const TICKET_TYPES = {
  custom_bot: {
    label: 'Custom Discord Bot Order',
    emoji: '🤖',
    prefix: 'bot-order',
    isOrder: true,
    desc: 'Order a custom Discord bot (tickets, economy, music, moderation, dashboards)'
  },
  bot_hosting: {
    label: 'Discord Bot Hosting',
    emoji: '⚡',
    prefix: 'bot-host',
    isOrder: true,
    desc: '24/7 uptime hosting for your Node.js or Python Discord bot'
  },
  web_hosting: {
    label: 'Website Hosting',
    emoji: '🌐',
    prefix: 'web-host',
    isOrder: true,
    desc: 'Fast, reliable hosting for portfolios, landing pages & web apps'
  },
  warranty_support: {
    label: 'Warranty & Technical Support',
    emoji: '🛡️',
    prefix: 'support',
    isOrder: false,
    desc: 'Bug fixes, updates, warranty claims, or billing questions'
  }
};

async function createTicketChannel(guild, user, typeKey, client) {
  const info = TICKET_TYPES[typeKey] || TICKET_TYPES.warranty_support;
  const cfg = (await GuildConfig.findOne({ guildId: guild.id }).lean()) || {};
  const env = client.envConfig;

  const staffRoleId = cfg.staffRoleId || env.staffRoleId;
  const parentCategoryId = info.isOrder
    ? cfg.ordersCategoryId || env.catOrdersId
    : cfg.supportCategoryId || env.catSupportId;

  const safeName = user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'client';
  const channelName = \`\${info.prefix}-\${safeName}\`;

  const existing = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildText && c.name === channelName
  );
  if (existing) return { channel: existing, alreadyOpen: true };

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory
      ]
    }
  ];

  if (staffRoleId) {
    overwrites.push({
      id: staffRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    });
  }

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: parentCategoryId || null,
    topic: \`Client: \${user.tag} (\${user.id}) | Service: \${info.label}\`,
    permissionOverwrites: overwrites
  });

  const embed = client.bwEmbed(
    \`▢ \${info.label}\`,
    [
      \`Welcome <@\${user.id}> to **GxY Hosting || Utility**.\`,
      '',
      'Please share the details below so our team can assist you:',
      typeKey === 'custom_bot'
        ? '• **Features needed** (tickets, music, moderation, leveling)\\n• **Budget & timeline**\\n• **Reference bot** (if any)'
        : typeKey === 'warranty_support'
          ? '• **Warranty / Order ID** (check with \\\`,warranty check <id>\\\`)\\n• **Issue or update requested**'
          : '• **Project / stack** (Node.js, Python, HTML/JS, etc.)\\n• **Plan duration** (Monthly / Quarterly)'
    ].join('\\n')
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('gxy_ticket_close')
      .setLabel('Close & Save Transcript')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );

  const pingText = staffRoleId ? \`<@\${user.id}> <@&\${staffRoleId}>\` : \`<@\${user.id}>\`;
  await channel.send({ content: pingText, embeds: [embed], components: [row] });

  await client.sendLog(
    guild,
    '▢ Ticket Opened',
    \`**Client:** <@\${user.id}> (\\\`\${user.tag}\\\`)\\n**Service:** \${info.label}\\n**Channel:** \${channel}\`,
    client.bwTheme.white
  );

  return { channel, alreadyOpen: false };
}

module.exports = {
  createTicketChannel,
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

  async execute(interaction, client) {
    const target = interaction.options.getChannel('channel') || interaction.channel;

    const embed = client.bwEmbed(
      '▢ Order & Support Desk',
      [
        'Select a service below to open a private ticket with **GxY Hosting**.',
        '',
        '• **Custom Discord Bot Order** — Tailored features & persistent storage',
        '• **Discord Bot Hosting** — 24/7 cloud hosting for Node.js & Python',
        '• **Website Hosting** — Fast static & dynamic deployments',
        '• **Warranty & Technical Support** — Bug fixes, updates & warranty claims'
      ].join('\\n'),
      [],
      {
        author: {
          name: 'GxY Hosting || Utility • Client Desk',
          iconURL: client.user.displayAvatarURL()
        },
        thumbnail: interaction.guild.iconURL({ dynamic: true }) || client.user.displayAvatarURL()
      }
    );

    const menu = new StringSelectMenuBuilder()
      .setCustomId('gxy_ticket_select')
      .setPlaceholder('Choose a GxY Hosting service...')
      .addOptions(
        Object.entries(TICKET_TYPES).map(([value, item]) => ({
          label: item.label,
          description: item.desc,
          value,
          emoji: item.emoji
        }))
      );

    await target.send({
      embeds: [embed],
      components: [new ActionRowBuilder().addComponents(menu)]
    });

    return interaction.reply({
      content: \`✅ **GxY Hosting** ticket panel posted in \${target}.\`,
      flags: MessageFlags.Ephemeral
    });
  },

  async handleComponent(interaction, client) {
    if (interaction.isStringSelectMenu() && interaction.customId === 'gxy_ticket_select') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const chosen = interaction.values[0];
      const { channel, alreadyOpen } = await createTicketChannel(
        interaction.guild,
        interaction.user,
        chosen,
        client
      );
      return interaction.editReply({
        content: alreadyOpen
          ? \`⚠️ You already have an open ticket for this service: \${channel}\`
          : \`✅ Ticket opened: \${channel}\`
      });
    }

    if (interaction.isButton() && interaction.customId === 'gxy_ticket_close') {
      await interaction.reply({ content: '🔒 Generating transcript and closing ticket in **5 seconds**...' });

      try {
        const cfg = (await GuildConfig.findOne({ guildId: interaction.guild.id }).lean()) || {};
        const transcriptChannelId = cfg.transcriptChannelId || client.envConfig.transcriptsChannelId;

        if (transcriptChannelId) {
          const logChannel = interaction.guild.channels.cache.get(transcriptChannelId);
          if (logChannel) {
            const messages = await interaction.channel.messages.fetch({ limit: 100 });
            const lines = [...messages.values()]
              .reverse()
              .map(
                (m) =>
                  \`[\${new Date(m.createdTimestamp).toISOString()}] \${m.author.tag}: \${m.content || '[Embed/Attachment]'}\`
              );
            const file = new AttachmentBuilder(Buffer.from(lines.join('\\n') || 'No messages', 'utf8'), {
              name: \`\${interaction.channel.name}-transcript.txt\`
            });

            const logEmbed = client.bwEmbed(
              '▢ Ticket Closed & Archived',
              null,
              [
                { name: 'Channel', value: \`\\\`\${interaction.channel.name}\\\`\`, inline: true },
                { name: 'Closed By', value: \`<@\${interaction.user.id}>\`, inline: true },
                { name: 'Topic', value: interaction.channel.topic || 'N/A', inline: false }
              ],
              { color: client.bwTheme.silver }
            );

            await logChannel.send({ embeds: [logEmbed], files: [file] });
          }
        }
      } catch (err) {
        console.error('Transcript save error:', err.message);
      }

      setTimeout(() => interaction.channel?.delete().catch(() => {}), 5000);
    }
  }
};
`
);

// 4. commands/warranty/warranty.js
writeFileSafe(
  'commands/warranty/warranty.js',
  `const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { Warranty } = require('../../utils/models');

function buildPassEmbed(record, client, titleOverride) {
  const now = Date.now();
  const active = record.expiresAt > now;
  const daysLeft = Math.max(0, Math.ceil((record.expiresAt - now) / 86400000));
  const expUnix = Math.floor(record.expiresAt / 1000);

  return client.embed({
    variant: active ? 'light' : 'dark',
    author: {
      name: 'GxY Hosting || Utility • Warranty Pass',
      iconURL: client.user.displayAvatarURL()
    },
    title:
      titleOverride ||
      (active ? \`▢ Active Warranty — \${record.orderId}\` : \`▢ Expired Warranty — \${record.orderId}\`),
    fields: [
      { name: 'Order ID', value: \`\\\`\${record.orderId}\\\`\`, inline: true },
      { name: 'Client', value: \`<@\${record.userId}>\`, inline: true },
      { name: 'Service', value: \`\\\`\${record.service}\\\`\`, inline: false },
      {
        name: 'Status',
        value: active ? \`\\\`ACTIVE\\\` (\${daysLeft} days left)\` : '\`EXPIRED\`',
        inline: true
      },
      { name: 'Valid Until', value: \`<t:\${expUnix}:F> (<t:\${expUnix}:R>)\`, inline: true }
    ]
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warranty')
    .setDescription('Issue, extend, or check GxY Hosting client warranties')
    .addSubcommand((sub) =>
      sub
        .setName('check')
        .setDescription('Check remaining warranty time by Order ID')
        .addStringOption((o) => o.setName('id').setDescription('Warranty / Order ID').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('issue')
        .setDescription('[Owner] Issue a new client warranty pass & roles')
        .addStringOption((o) => o.setName('id').setDescription('Unique Order ID').setRequired(true))
        .addUserOption((o) => o.setName('client').setDescription('Client user').setRequired(true))
        .addIntegerOption((o) => o.setName('days').setDescription('Coverage in days').setRequired(true).setMinValue(1))
        .addStringOption((o) => o.setName('service').setDescription('Service name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('extend')
        .setDescription('[Owner] Add bonus warranty days to an Order ID')
        .addStringOption((o) => o.setName('id').setDescription('Warranty / Order ID').setRequired(true))
        .addIntegerOption((o) => o.setName('days').setDescription('Extra days').setRequired(true).setMinValue(1))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const ownerIds = client.envConfig?.ownerIds || [];

    if ((sub === 'issue' || sub === 'extend') && ownerIds.length > 0 && !ownerIds.includes(interaction.user.id)) {
      return interaction.reply({
        content: '🔒 Only **GxY Hosting** owners can issue or extend warranties.',
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply();

    if (sub === 'check') {
      const id = interaction.options.getString('id', true).trim();
      const record = await Warranty.findOne({ key: id.toLowerCase() }).lean();
      if (!record) {
        return interaction.editReply({ content: \`🔍 No warranty found for ID \\\`\${id}\\\`.\` });
      }
      return interaction.editReply({ embeds: [buildPassEmbed(record, client)] });
    }

    if (sub === 'issue') {
      const orderId = interaction.options.getString('id', true).trim();
      const targetUser = interaction.options.getUser('client', true);
      const days = interaction.options.getInteger('days', true);
      const service = interaction.options.getString('service', true);
      const now = Date.now();

      const record = await Warranty.findOneAndUpdate(
        { key: orderId.toLowerCase() },
        {
          orderId,
          key: orderId.toLowerCase(),
          userId: targetUser.id,
          service,
          startedAt: now,
          expiresAt: now + days * 86400000
        },
        { upsert: true, new: true }
      ).lean();

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (member) {
        if (client.envConfig.verifiedClientRoleId) {
          await member.roles.add(client.envConfig.verifiedClientRoleId).catch(() => {});
        }
        if (client.envConfig.activeWarrantyRoleId) {
          await member.roles.add(client.envConfig.activeWarrantyRoleId).catch(() => {});
        }
      }

      await client.sendLog(
        interaction.guild,
        '▢ Warranty Issued',
        \`**Order ID:** \\\`\${orderId}\\\`\\n**Client:** <@\${targetUser.id}>\\n**Service:** \${service}\\n**Duration:** \${days} days\`,
        client.bwTheme.white
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(record, client, \`▢ Warranty Issued — \${record.orderId}\`)]
      });
    }

    if (sub === 'extend') {
      const id = interaction.options.getString('id', true).trim();
      const extraDays = interaction.options.getInteger('days', true);
      const existing = await Warranty.findOne({ key: id.toLowerCase() }).lean();
      if (!existing) {
        return interaction.editReply({ content: \`🔍 No warranty found for ID \\\`\${id}\\\`.\` });
      }

      const base = existing.expiresAt > Date.now() ? existing.expiresAt : Date.now();
      const updated = await Warranty.findOneAndUpdate(
        { key: id.toLowerCase() },
        { expiresAt: base + extraDays * 86400000 },
        { new: true }
      ).lean();

      const member = await interaction.guild.members.fetch(existing.userId).catch(() => null);
      if (member && client.envConfig.activeWarrantyRoleId) {
        await member.roles.add(client.envConfig.activeWarrantyRoleId).catch(() => {});
      }

      await client.sendLog(
        interaction.guild,
        '▢ Warranty Extended',
        \`**Order ID:** \\\`\${existing.orderId}\\\`\\n**Added:** +\${extraDays} days\\n**By:** <@\${interaction.user.id}>\`,
        client.bwTheme.silver
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(updated, client, \`▢ Warranty Extended (+\${extraDays} Days)\`)]
      });
    }
  }
};
`
);

// 5. commands/business/vouch.js
writeFileSafe(
  'commands/business/vouch.js',
  `const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { GuildConfig, Vouch } = require('../../utils/models');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('vouch')
    .setDescription('Leave an official review for GxY Hosting')
    .addIntegerOption((o) =>
      o
        .setName('rating')
        .setDescription('Star rating (1 to 5)')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(5)
    )
    .addStringOption((o) =>
      o.setName('service').setDescription('What did you order? (e.g. Custom Bot, Bot Hosting)').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('review').setDescription('Your honest feedback').setRequired(true)
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const stars = interaction.options.getInteger('rating', true);
    const service = interaction.options.getString('service', true);
    const review = interaction.options.getString('review', true);

    await Vouch.create({
      guildId: interaction.guild.id,
      userId: interaction.user.id,
      userTag: interaction.user.tag,
      stars,
      service,
      review
    });

    const totalVouches = await Vouch.countDocuments({ guildId: interaction.guild.id });
    const cfg = (await GuildConfig.findOne({ guildId: interaction.guild.id }).lean()) || {};
    const vouchChannelId = cfg.vouchChannelId || client.envConfig.reviewsChannelId;
    const targetChannel =
      (vouchChannelId && interaction.guild.channels.cache.get(vouchChannelId)) ||
      interaction.channel;

    if (client.envConfig.verifiedClientRoleId && interaction.member) {
      await interaction.member.roles.add(client.envConfig.verifiedClientRoleId).catch(() => {});
    }

    const embed = client.bwLightEmbed(
      '★'.repeat(stars) + '☆'.repeat(5 - stars),
      \`> "\${review}"\`,
      [
        { name: 'Client', value: \`<@\${interaction.user.id}>\`, inline: true },
        { name: 'Service', value: \`\\\`\${service}\\\`\`, inline: true }
      ],
      {
        author: {
          name: \`Verified Client Review #\${totalVouches}\`,
          iconURL: interaction.user.displayAvatarURL({ dynamic: true })
        }
      }
    );

    await targetChannel.send({ embeds: [embed] });
    return interaction.editReply({
      content: \`✅ Thank you! Your **\${stars}-star** review has been posted in \${targetChannel}.\`
    });
  }
};
`
);

console.log('\n🎉 Applied black-and-white top-level embeds without creating utils/embed.js!');