const fs = require('fs');
const path = require('path');

const files = {
  'package.json': JSON.stringify(
    {
      name: 'gxy-hosting-utility',
      version: '1.2.0',
      description: 'Official management, ticket, warranty, vouch & utility bot for GxY Hosting',
      main: 'index.js',
      scripts: {
        start: 'node index.js'
      },
      dependencies: {
        'discord.js': '^14.16.3',
        dotenv: '^16.4.5',
        mongoose: '^8.8.0'
      }
    },
    null,
    2
  ),

  '.gitignore': `node_modules/\n.env\n`,

  'index.js': `require('dotenv').config();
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
client.brand = {
  name: 'GxY Hosting || Utility',
  color: '#5865F2',
  accent: '#00D4AA',
  footer: 'GxY Hosting || Utility • Website & Discord Bot Hosting'
};

// Centralized ENV configuration matching your exact variable names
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

client.sendLog = async function (guild, title, description, color = '#5865F2') {
  try {
    const channelId = client.envConfig.logsChannelId;
    if (!channelId) return;
    const ch =
      guild?.channels?.cache?.get(channelId) ||
      (await client.channels.fetch(channelId).catch(() => null));
    if (!ch) return;

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(title)
      .setDescription(description)
      .setFooter({ text: client.brand.footer })
      .setTimestamp();

    await ch.send({ embeds: [embed] });
  } catch (err) {
    console.error('Log send error:', err.message);
  }
};

// Keep-alive HTTP server for Render
const port = process.env.PORT || 10000;
http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('GxY Hosting || Utility is online!');
  })
  .listen(port, () => console.log(\`🌐 Keep-alive server listening on port \${port}\`));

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
    const event = require(path.join(__dirname, file));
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
    if (!client.envConfig.mongoUri) throw new Error('Missing MONGO_URI in environment');
    if (!client.envConfig.token) throw new Error('Missing TOKEN in environment');

    await mongoose.connect(client.envConfig.mongoUri, { serverSelectionTimeoutMS: 10000 });
    console.log('✅ Connected to MongoDB');

    loadCommands('commands');
    loadEvents('events');

    client.once('ready', async () => {
      console.log(\`🚀 Logged in as \${client.user.tag} (Prefix: \${client.defaultPrefix})\`);
      client.user.setPresence({
        activities: [{ name: 'GxY Hosting || Utility | ,help', type: ActivityType.Watching }],
        status: 'online'
      });

      await syncSlashCommands(client.user.id).catch((e) =>
        console.error('Slash sync error:', e.message)
      );
    });

    await client.login(client.envConfig.token);
  } catch (err) {
    console.error('❌ Startup failure:', err);
    process.exit(1);
  }
}

start();
`,

  'utils/models.js': `const mongoose = require('mongoose');

const guildConfigSchema = new mongoose.Schema({
  guildId: { type: String, unique: true, required: true },
  prefix: { type: String, default: ',' },
  staffRoleId: { type: String, default: null },
  ordersCategoryId: { type: String, default: null },
  supportCategoryId: { type: String, default: null },
  transcriptChannelId: { type: String, default: null },
  logsChannelId: { type: String, default: null },
  vouchChannelId: { type: String, default: null },
  welcomeChannelId: { type: String, default: null },
  autoRoleId: { type: String, default: null }
});

const warrantySchema = new mongoose.Schema({
  orderId: { type: String, unique: true, required: true },
  key: { type: String, unique: true, required: true },
  userId: { type: String, required: true },
  service: { type: String, required: true },
  startedAt: { type: Number, required: true },
  expiresAt: { type: Number, required: true }
});

const vouchSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  userTag: { type: String, required: true },
  stars: { type: Number, min: 1, max: 5, required: true },
  service: { type: String, required: true },
  review: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = {
  GuildConfig: mongoose.models.GuildConfig || mongoose.model('GuildConfig', guildConfigSchema),
  Warranty: mongoose.models.Warranty || mongoose.model('Warranty', warrantySchema),
  Vouch: mongoose.models.Vouch || mongoose.model('Vouch', vouchSchema)
};
`,

  'events/messageCreate.js': `const { Events, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { GuildConfig } = require('../utils/models');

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

    if (!message.content.startsWith(prefix)) return;

    const args = message.content.slice(prefix.length).trim().split(/\\s+/).filter(Boolean);
    if (!args.length) return;

    const cmdName = args.shift().toLowerCase();

    try {
      if (cmdName === 'help') {
        const embed = new EmbedBuilder()
          .setColor(client.brand.color)
          .setTitle('📌 GxY Hosting || Utility — Commands')
          .setDescription(
            [
              \`Base prefix: \\\`\${prefix}\\\` (slash \\\`/\\\` commands also active)\`,
              '',
              \`• \\\`\${prefix}ping\\\` — Bot status & latency\`,
              \`• \\\`\${prefix}plans\\\` — View GxY Hosting services & order\`,
              \`• \\\`\${prefix}warranty check <id>\\\` — Check warranty pass\`,
              \`• \\\`\${prefix}serverinfo\\\` / \\\`\${prefix}userinfo [@user]\\\` — Server & user stats\`,
              \`• \\\`\${prefix}setprefix <symbol>\\\` — Change server prefix (Admin)\`
            ].join('\\n')
          )
          .setFooter({ text: client.brand.footer })
          .setTimestamp();
        return message.reply({ embeds: [embed] });
      }

      if (cmdName === 'setprefix') {
        if (!message.member?.permissions?.has(PermissionFlagsBits.ManageGuild)) {
          return message.reply('🔒 You need **Manage Server** permission to change the prefix.');
        }
        const nextPrefix = args[0];
        if (!nextPrefix || nextPrefix.length > 5) {
          return message.reply(\`❌ Usage: \\\`\${prefix}setprefix <1-5 chars>\\\` (default: \\\` , \\\`).\`);
        }

        await GuildConfig.findOneAndUpdate(
          { guildId: message.guild.id },
          { $set: { prefix: nextPrefix } },
          { upsert: true }
        );
        return message.reply(\`✅ Server prefix updated to \\\`\${nextPrefix}\\\`.\`);
      }

      if (cmdName === 'ping' || cmdName === 'serverinfo' || cmdName === 'userinfo') {
        const utilCmd = client.commands.get('utility');
        if (!utilCmd) return;
        const targetUser =
          cmdName === 'userinfo' ? message.mentions.users.first() || message.author : null;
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
        return message.reply(\`ℹ️ Usage: \\\`\${prefix}warranty check <order-id>\\\`\`);
      }
    } catch (err) {
      console.error('Prefix command error:', err);
      return message.reply(\`❌ Error: \\\`\${err.message || 'Command failed'}\\\`\`).catch(() => {});
    }
  }
};
`,

  'events/interactionCreate.js': `const { Events, MessageFlags } = require('discord.js');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    const activeClient = client || interaction.client;

    try {
      if (interaction.isChatInputCommand()) {
        const command = activeClient.commands.get(interaction.commandName);
        if (!command) {
          return interaction.reply({
            content: \`❌ Command \\\`/\${interaction.commandName}\\\` not found.\`,
            flags: MessageFlags.Ephemeral
          });
        }

        if (command.ownerOnly) {
          const ownerIds = activeClient.envConfig?.ownerIds || [];
          if (ownerIds.length > 0 && !ownerIds.includes(interaction.user.id)) {
            return interaction.reply({
              content: '🔒 This command is restricted to **GxY Hosting** owners.',
              flags: MessageFlags.Ephemeral
            });
          }
        }

        await command.execute(interaction, activeClient);
        return;
      }

      if (
        interaction.isButton() ||
        interaction.isAnySelectMenu() ||
        interaction.isModalSubmit()
      ) {
        const id = interaction.customId || '';

        if (id.startsWith('gxy_ticket')) {
          const ticketCmd = activeClient.commands.get('ticketpanel');
          if (typeof ticketCmd?.handleComponent === 'function') {
            await ticketCmd.handleComponent(interaction, activeClient);
            return;
          }
        }

        if (id.startsWith('gxy_plans')) {
          const plansCmd = activeClient.commands.get('plans');
          if (typeof plansCmd?.handleComponent === 'function') {
            await plansCmd.handleComponent(interaction, activeClient);
            return;
          }
        }
      }
    } catch (err) {
      console.error('❌ Interaction error:', err);
      const msg = \`❌ Error: \\\`\${err.message || 'Something went wrong'}\\\`\`;
      try {
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content: msg, flags: MessageFlags.Ephemeral });
        } else {
          await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
        }
      } catch {}
    }
  }
};
`,

  'events/guildMemberAdd.js': `const { Events, EmbedBuilder } = require('discord.js');
const { GuildConfig } = require('../utils/models');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member, client) {
    try {
      const cfg = (await GuildConfig.findOne({ guildId: member.guild.id }).lean()) || {};
      const autoRoleId = cfg.autoRoleId || client.envConfig.memberRoleId;

      if (autoRoleId) {
        await member.roles.add(autoRoleId).catch(() => {});
      }

      if (cfg.welcomeChannelId) {
        const channel = member.guild.channels.cache.get(cfg.welcomeChannelId);
        if (channel) {
          const embed = new EmbedBuilder()
            .setColor(client.brand.accent)
            .setTitle(\`👋 Welcome to \${member.guild.name}!\`)
            .setDescription(
              \`Hey <@\${member.id}>, welcome to **GxY Hosting || Utility**!\\n\` +
              \`• Explore our services with \\\`,plans\\\` or \\\`/plans\\\`\\n\` +
              \`• Open an order or support ticket anytime from our ticket desk\`
            )
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
            .setFooter({ text: client.brand.footer })
            .setTimestamp();

          await channel.send({ content: \`<@\${member.id}>\`, embeds: [embed] });
        }
      }
    } catch (err) {
      console.error('Welcome event error:', err.message);
    }
  }
};
`,

  'commands/admin/setup.js': `const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  MessageFlags
} = require('discord.js');
const { GuildConfig } = require('../../utils/models');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('View or override GxY Hosting || Utility channels, roles & prefix')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('prefix').setDescription('Server command prefix (default: ,)'))
    .addChannelOption((o) =>
      o
        .setName('welcome')
        .setDescription('Channel for new member welcome embeds')
        .addChannelTypes(ChannelType.GuildText)
    )
    .addRoleOption((o) => o.setName('staff_role').setDescription('Override staff role'))
    .addChannelOption((o) =>
      o
        .setName('orders_category')
        .setDescription('Override Orders category')
        .addChannelTypes(ChannelType.GuildCategory)
    )
    .addChannelOption((o) =>
      o
        .setName('support_category')
        .setDescription('Override Support category')
        .addChannelTypes(ChannelType.GuildCategory)
    )
    .addChannelOption((o) =>
      o
        .setName('transcripts')
        .setDescription('Override closed ticket transcripts channel')
        .addChannelTypes(ChannelType.GuildText)
    )
    .addChannelOption((o) =>
      o
        .setName('vouches')
        .setDescription('Override client reviews/vouches channel')
        .addChannelTypes(ChannelType.GuildText)
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const update = {};
    const prefixOpt = interaction.options.getString('prefix');
    const welcome = interaction.options.getChannel('welcome');
    const staffRole = interaction.options.getRole('staff_role');
    const ordersCat = interaction.options.getChannel('orders_category');
    const supportCat = interaction.options.getChannel('support_category');
    const transcripts = interaction.options.getChannel('transcripts');
    const vouches = interaction.options.getChannel('vouches');

    if (prefixOpt) update.prefix = prefixOpt.trim().slice(0, 5);
    if (welcome) update.welcomeChannelId = welcome.id;
    if (staffRole) update.staffRoleId = staffRole.id;
    if (ordersCat) update.ordersCategoryId = ordersCat.id;
    if (supportCat) update.supportCategoryId = supportCat.id;
    if (transcripts) update.transcriptChannelId = transcripts.id;
    if (vouches) update.vouchChannelId = vouches.id;

    const cfg = await GuildConfig.findOneAndUpdate(
      { guildId: interaction.guild.id },
      { $set: update },
      { upsert: true, new: true }
    ).lean();

    const env = client.envConfig;
    const effPrefix = cfg.prefix || client.defaultPrefix || ',';
    const effStaff = cfg.staffRoleId || env.staffRoleId;
    const effOrders = cfg.ordersCategoryId || env.catOrdersId;
    const effSupport = cfg.supportCategoryId || env.catSupportId;
    const effTranscripts = cfg.transcriptChannelId || env.transcriptsChannelId;
    const effVouches = cfg.vouchChannelId || env.reviewsChannelId;
    const effLogs = cfg.logsChannelId || env.logsChannelId;

    const embed = new EmbedBuilder()
      .setColor(client.brand.accent)
      .setTitle('⚙️ GxY Hosting || Utility — Active Configuration')
      .addFields(
        { name: 'Base Prefix', value: \`\\\`\${effPrefix}\\\`\`, inline: true },
        { name: 'Staff Role', value: effStaff ? \`<@&\${effStaff}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Orders Category', value: effOrders ? \`<#\${effOrders}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Support Category', value: effSupport ? \`<#\${effSupport}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Transcripts', value: effTranscripts ? \`<#\${effTranscripts}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Reviews / Vouches', value: effVouches ? \`<#\${effVouches}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Logs Channel', value: effLogs ? \`<#\${effLogs}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Welcome Channel', value: cfg.welcomeChannelId ? \`<#\${cfg.welcomeChannelId}>\` : '\\\`Not set\\\`', inline: true },
        { name: 'Active Warranty Role', value: env.activeWarrantyRoleId ? \`<@&\${env.activeWarrantyRoleId}>\` : '\\\`Not set\\\`', inline: true }
      )
      .setFooter({ text: client.brand.footer })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }
};
`,

  'commands/tickets/ticketpanel.js': `const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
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

  const embed = new EmbedBuilder()
    .setColor(client.brand.color)
    .setTitle(\`\${info.emoji} \${info.label}\`)
    .setDescription(
      [
        \`Welcome <@\${user.id}> to **GxY Hosting || Utility**!\`,
        '',
        'Please share the details below so our team can assist you immediately:',
        typeKey === 'custom_bot'
          ? '• **Features needed** (e.g., tickets, music, moderation, leveling)\\n• **Budget & deadline**\\n• **Reference bot** (if any)'
          : typeKey === 'warranty_support'
            ? '• **Warranty / Order ID** (check with \\\`,warranty check <id>\\\`)\\n• **Issue or update requested**'
            : '• **Project / Bot language** (Node.js, Python, HTML/JS, etc.)\\n• **Plan duration** (Monthly / Quarterly)'
      ].join('\\n')
    )
    .setFooter({ text: client.brand.footer })
    .setTimestamp();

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
    '🎫 Ticket Opened',
    \`**Client:** <@\${user.id}> (\\\`\${user.tag}\\\`)\\n**Service:** \${info.label}\\n**Channel:** \${channel}\`,
    client.brand.accent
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

    const embed = new EmbedBuilder()
      .setColor(client.brand.color)
      .setAuthor({
        name: 'GxY Hosting || Utility • Client Desk',
        iconURL: client.user.displayAvatarURL()
      })
      .setTitle('🚀 Start an Order or Get Support')
      .setDescription(
        [
          'Select a service from the menu below to open a private 1-on-1 ticket with **GxY Hosting**.',
          '',
          '🤖 **Custom Discord Bots** — Built to your exact specs with 24/7 database persistence',
          '⚡ **Discord Bot Hosting** — Reliable 24/7 cloud hosting with zero downtime',
          '🌐 **Website Hosting** — Fast static & dynamic website deployments',
          '🛡️ **Warranty & Support** — Free warranty fixes & technical assistance'
        ].join('\\n')
      )
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }) || client.user.displayAvatarURL())
      .setFooter({ text: client.brand.footer })
      .setTimestamp();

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

            const logEmbed = new EmbedBuilder()
              .setColor('#E74C3C')
              .setTitle('📑 Ticket Closed & Archived')
              .addFields(
                { name: 'Channel', value: \`\\\`\${interaction.channel.name}\\\`\`, inline: true },
                { name: 'Closed By', value: \`<@\${interaction.user.id}>\`, inline: true },
                { name: 'Topic', value: interaction.channel.topic || 'N/A', inline: false }
              )
              .setFooter({ text: client.brand.footer })
              .setTimestamp();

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
`,

  'commands/business/plans.js': `const {
  SlashCommandBuilder,
  EmbedBuilder,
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
    const embed = new EmbedBuilder()
      .setColor(client.brand.accent)
      .setAuthor({
        name: 'GxY Hosting || Utility • Official Plans',
        iconURL: client.user.displayAvatarURL()
      })
      .setTitle('💎 GxY Hosting Services & Packages')
      .setDescription('Fast, reliable hosting and custom-coded Discord bots backed by official warranty coverage.')
      .addFields(
        {
          name: '🤖 Custom Discord Bots',
          value:
            '• **Starter Bot:** Tickets, welcome, moderation & custom commands\\n' +
            '• **Pro Studio Bot:** MongoDB persistence, economy, leveling, music & GUI panels\\n' +
            '• **Includes:** Full setup + **4-Month Bug-Fix Warranty**',
          inline: false
        },
        {
          name: '⚡ 24/7 Discord Bot Hosting',
          value:
            '• Node.js & Python support\\n' +
            '• Auto-restart & zero-sleep uptime\\n' +
            '• MongoDB cloud integration included',
          inline: true
        },
        {
          name: '🌐 Website Hosting',
          value:
            '• Custom domain & SSL support\\n' +
            '• Ultra-fast global CDN delivery\\n' +
            '• Ideal for portfolios, servers & stores',
          inline: true
        }
      )
      .setFooter({ text: client.brand.footer })
      .setTimestamp();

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
`,

  'commands/business/vouch.js': `const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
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

    const embed = new EmbedBuilder()
      .setColor('#FFD166')
      .setAuthor({
        name: \`New Client Review (#\${totalVouches})\`,
        iconURL: interaction.user.displayAvatarURL({ dynamic: true })
      })
      .setTitle('⭐'.repeat(stars) + '☆'.repeat(5 - stars))
      .setDescription(\`> "\${review}"\`)
      .addFields(
        { name: 'Client', value: \`<@\${interaction.user.id}>\`, inline: true },
        { name: 'Service', value: \`\\\`\${service}\\\`\`, inline: true }
      )
      .setFooter({ text: client.brand.footer })
      .setTimestamp();

    await targetChannel.send({ embeds: [embed] });
    return interaction.editReply({
      content: \`✅ Thank you! Your **\${stars}-star** review has been posted in \${targetChannel}.\`
    });
  }
};
`,

  'commands/warranty/warranty.js': `const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const { Warranty } = require('../../utils/models');

function buildPassEmbed(record, client, titleOverride) {
  const now = Date.now();
  const active = record.expiresAt > now;
  const daysLeft = Math.max(0, Math.ceil((record.expiresAt - now) / 86400000));
  const expUnix = Math.floor(record.expiresAt / 1000);

  return new EmbedBuilder()
    .setColor(active ? client.brand.accent : '#E74C3C')
    .setAuthor({
      name: 'GxY Hosting || Utility • Warranty Pass',
      iconURL: client.user.displayAvatarURL()
    })
    .setTitle(titleOverride || (active ? \`🛡️ Active Warranty — \${record.orderId}\` : \`⚠️ Expired Warranty — \${record.orderId}\`))
    .addFields(
      { name: 'Order / Warranty ID', value: \`\\\`\${record.orderId}\\\`\`, inline: true },
      { name: 'Client', value: \`<@\${record.userId}>\`, inline: true },
      { name: 'Service', value: \`\\\`\${record.service}\\\`\`, inline: false },
      {
        name: 'Coverage Status',
        value: active ? \`🟢 **ACTIVE** (\${daysLeft} days left)\` : '🔴 **EXPIRED**',
        inline: true
      },
      { name: 'Valid Until', value: \`<t:\${expUnix}:F> (<t:\${expUnix}:R>)\`, inline: true }
    )
    .setFooter({ text: client.brand.footer })
    .setTimestamp();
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
        .addStringOption((o) => o.setName('id').setDescription('Unique Order ID (e.g. RedPanda)').setRequired(true))
        .addUserOption((o) => o.setName('client').setDescription('Client user').setRequired(true))
        .addIntegerOption((o) => o.setName('days').setDescription('Coverage in days (e.g. 120)').setRequired(true).setMinValue(1))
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
        '🛡️ Warranty Issued',
        \`**Order ID:** \\\`\${orderId}\\\`\\n**Client:** <@\${targetUser.id}>\\n**Service:** \${service}\\n**Duration:** \${days} days\`,
        client.brand.accent
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(record, client, \`✅ Warranty Issued — \${record.orderId}\`)]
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
        '➕ Warranty Extended',
        \`**Order ID:** \\\`\${existing.orderId}\\\`\\n**Added:** +\${extraDays} days\\n**By:** <@\${interaction.user.id}>\`,
        client.brand.color
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(updated, client, \`➕ Warranty Extended (+\${extraDays} Days)\`)]
      });
    }
  }
};
`,

  'commands/utility/utility.js': `const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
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
      const embed = new EmbedBuilder()
        .setColor(client.brand.color)
        .setTitle('🏓 GxY Hosting || Utility — Status')
        .addFields(
          { name: 'WebSocket Ping', value: \`\\\`\${client.ws.ping}ms\\\`\`, inline: true },
          { name: 'Uptime', value: \`\\\`\${Math.floor(uptimeSec / 3600)}h \${Math.floor((uptimeSec % 3600) / 60)}m\\\`\`, inline: true },
          { name: 'Base Prefix', value: \`\\\`\${client.defaultPrefix || ','}\\\`\`, inline: true }
        )
        .setFooter({ text: client.brand.footer })
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'serverinfo') {
      const { guild } = interaction;
      const embed = new EmbedBuilder()
        .setColor(client.brand.color)
        .setTitle(\`📊 \${guild.name}\`)
        .setThumbnail(guild.iconURL({ dynamic: true }))
        .addFields(
          { name: 'Owner', value: \`<@\${guild.ownerId}>\`, inline: true },
          { name: 'Members', value: \`\\\`\${guild.memberCount}\\\`\`, inline: true },
          { name: 'Created', value: \`<t:\${Math.floor(guild.createdTimestamp / 1000)}:R>\`, inline: true }
        )
        .setFooter({ text: client.brand.footer })
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'userinfo') {
      const user = interaction.options.getUser('target') || interaction.user;
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      const embed = new EmbedBuilder()
        .setColor(client.brand.color)
        .setTitle(\`👤 \${user.tag}\`)
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'User ID', value: \`\\\`\${user.id}\\\`\`, inline: true },
          { name: 'Account Created', value: \`<t:\${Math.floor(user.createdTimestamp / 1000)}:R>\`, inline: true },
          {
            name: 'Joined Server',
            value: member ? \`<t:\${Math.floor(member.joinedTimestamp / 1000)}:R>\` : '\\\`N/A\\\`',
            inline: true
          }
        )
        .setFooter({ text: client.brand.footer })
        .setTimestamp();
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

      const embed = new EmbedBuilder()
        .setColor(client.brand.accent)
        .setAuthor({ name: 'GxY Hosting || Utility • Announcement', iconURL: client.user.displayAvatarURL() })
        .setTitle(title)
        .setDescription(message)
        .setFooter({ text: client.brand.footer })
        .setTimestamp();

      await target.send({ embeds: [embed] });
      return interaction.reply({
        content: \`✅ Announcement posted in \${target}.\`,
        flags: MessageFlags.Ephemeral
      });
    }
  }
};
`
};

for (const [relPath, content] of Object.entries(files)) {
  const fullPath = path.join(__dirname, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, { encoding: 'utf8' });
  console.log(`✅ Created ${relPath}`);
}

console.log('\n🎉 GxY Hosting || Utility v1.2.0 generated with base prefix ","!');