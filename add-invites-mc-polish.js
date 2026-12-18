const fs = require('fs');
const path = require('path');

function writeFileSafe(relPath, content) {
  const fullPath = path.join(__dirname, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, { encoding: 'utf8' });
  console.log(`✅ Updated ${relPath}`);
}

// 1. index.js with invite cache tracking & styled BW embeds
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
  silver: '#CBD5E1',
  muted: '#64748B',
  line: '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
  footer: 'GxY Hosting || Utility  •  Black & White Edition'
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.MessageContent
  ]
});

client.commands = new Collection();
client.defaultPrefix = ',';
client.bwTheme = BW_THEME;
client.inviteCache = new Map(); // guildId -> Map(code -> uses)

client.brand = {
  name: 'GxY Hosting || Utility',
  black: BW_THEME.black,
  white: BW_THEME.white,
  silver: BW_THEME.silver,
  muted: BW_THEME.muted,
  line: BW_THEME.line,
  color: BW_THEME.black,
  accent: BW_THEME.white,
  footer: BW_THEME.footer
};

client.line = function (length = 28) {
  return '━'.repeat(Math.max(8, Math.min(40, length)));
};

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

  if (author) {
    embed.setAuthor({
      name: author.name,
      iconURL: author.iconURL || client.user?.displayAvatarURL?.() || undefined
    });
  }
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

    const body = description
      ? \`\${BW_THEME.line}\\n\${description}\\n\${BW_THEME.line}\`
      : BW_THEME.line;

    const embed = client.bwEmbed(title, body, [], {
      color,
      author: { name: '📋 AUDIT LOG  •  GxY Hosting || Utility' }
    });
    await ch.send({ embeds: [embed] });
  } catch (err) {
    console.error('Log send error:', err.message);
  }
};

client.refreshGuildInvites = async function (guild) {
  try {
    if (!guild?.invites) return;
    const fetched = await guild.invites.fetch().catch(() => null);
    if (!fetched) return;
    const map = new Map();
    for (const inv of fetched.values()) {
      map.set(inv.code, {
        uses: inv.uses || 0,
        inviterId: inv.inviter?.id || null
      });
    }
    client.inviteCache.set(guild.id, map);
  } catch (err) {
    console.error('Invite cache refresh error:', err.message);
  }
};

// Keep-alive HTTP server for Render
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

      for (const guild of client.guilds.cache.values()) {
        await client.refreshGuildInvites(guild);
      }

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

// 2. utils/models.js with InviteStat model
writeFileSafe(
  'utils/models.js',
  `const mongoose = require('mongoose');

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

const userStatusSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  afkReason: { type: String, default: null },
  afkSince: { type: Number, default: null },
  busyReason: { type: String, default: null },
  busySince: { type: Number, default: null }
});
userStatusSchema.index({ guildId: 1, userId: 1 }, { unique: true });

const warningSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  moderatorId: { type: String, required: true },
  reason: { type: String, required: true },
  createdAt: { type: Number, default: Date.now }
});

const inviteStatSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  total: { type: Number, default: 0 },
  regular: { type: Number, default: 0 },
  leaves: { type: Number, default: 0 },
  invitedBy: { type: String, default: null }
});
inviteStatSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = {
  GuildConfig: mongoose.models.GuildConfig || mongoose.model('GuildConfig', guildConfigSchema),
  Warranty: mongoose.models.Warranty || mongoose.model('Warranty', warrantySchema),
  Vouch: mongoose.models.Vouch || mongoose.model('Vouch', vouchSchema),
  UserStatus: mongoose.models.UserStatus || mongoose.model('UserStatus', userStatusSchema),
  Warning: mongoose.models.Warning || mongoose.model('Warning', warningSchema),
  InviteStat: mongoose.models.InviteStat || mongoose.model('InviteStat', inviteStatSchema)
};
`
);

// 3. Invite & Member Count commands (,i, ,invites, ,mc, ,membercount + /invites, /membercount)
writeFileSafe(
  'commands/utility/stats.js',
  `const { SlashCommandBuilder } = require('discord.js');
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
    \`📨 Invite Tracker  •  \${targetUser.username}\`,
    [
      \`\${client.brand.line}\`,
      \`Invite analytics for <@\${targetUser.id}> in **\${guild.name}**.\`,
      \`\${client.brand.line}\`
    ].join('\\n'),
    [
      { name: '✨ Total Invites', value: \`\\\`\${total}\\\`\`, inline: true },
      { name: '✅ Active / Net', value: \`\\\`\${net}\\\`\`, inline: true },
      { name: '🚪 Left Server', value: \`\\\`\${leaves}\\\`\`, inline: true },
      {
        name: '🔗 Invited By',
        value: stat?.invitedBy ? \`<@\${stat.invitedBy}>\` : '\`Unknown / Vanity\`',
        inline: true
      },
      { name: '👤 User ID', value: \`\\\`\${targetUser.id}\\\`\`, inline: true }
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
    \`👥 Member Count  •  \${guild.name}\`,
    [
      \`\${client.brand.line}\`,
      \`Live population breakdown for **\${guild.name}**.\`,
      \`\${client.brand.line}\`
    ].join('\\n'),
    [
      { name: '🌐 Total Members', value: \`\\\`\${total}\\\`\`, inline: true },
      { name: '🧑 Humans', value: \`\\\`\${humans}\\\`\`, inline: true },
      { name: '🤖 Bots', value: \`\\\`\${bots}\\\`\`, inline: true },
      { name: '🟢 Seen Online', value: \`\\\`\${online}\\\`\`, inline: true },
      { name: '👑 Owner', value: \`<@\${guild.ownerId}>\`, inline: true },
      { name: '🆔 Server ID', value: \`\\\`\${guild.id}\\\`\`, inline: true }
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
`
);

// 4. guildMemberAdd.js & guildMemberRemove.js for accurate invite tracking + welcome
writeFileSafe(
  'events/guildMemberAdd.js',
  `const { Events } = require('discord.js');
const { GuildConfig, InviteStat } = require('../utils/models');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member, client) {
    try {
      const cfg = (await GuildConfig.findOne({ guildId: member.guild.id }).lean()) || {};
      const autoRoleId = cfg.autoRoleId || client.envConfig.memberRoleId;

      if (autoRoleId) {
        await member.roles.add(autoRoleId).catch(() => {});
      }

      // Detect which invite was used
      let usedInviterId = null;
      const cached = client.inviteCache.get(member.guild.id);
      const freshInvites = await member.guild.invites.fetch().catch(() => null);

      if (freshInvites) {
        for (const inv of freshInvites.values()) {
          const prevUses = cached?.get(inv.code)?.uses ?? 0;
          const curUses = inv.uses || 0;
          if (curUses > prevUses && inv.inviter?.id) {
            usedInviterId = inv.inviter.id;
            break;
          }
        }
        await client.refreshGuildInvites(member.guild);
      }

      if (usedInviterId) {
        await InviteStat.findOneAndUpdate(
          { guildId: member.guild.id, userId: usedInviterId },
          { $inc: { total: 1, regular: 1 } },
          { upsert: true }
        );
        await InviteStat.findOneAndUpdate(
          { guildId: member.guild.id, userId: member.id },
          { $set: { invitedBy: usedInviterId } },
          { upsert: true }
        );
      }

      if (cfg.welcomeChannelId) {
        const channel = member.guild.channels.cache.get(cfg.welcomeChannelId);
        if (channel) {
          const embed = client.bwLightEmbed(
            \`👋 Welcome  •  \${member.user.username}\`,
            [
              client.brand.line,
              \`Hey <@\${member.id}>, welcome to **\${member.guild.name}**!\`,
              usedInviterId ? \`📨 Invited by <@\${usedInviterId}>\` : \`🔗 Joined via invite link\`,
              \`💡 Type \\\`,help\\\` or \\\`/plans\\\` to get started.\`,
              client.brand.line
            ].join('\\n'),
            [
              { name: '👥 Member #', value: \`\\\`\${member.guild.memberCount}\\\`\`, inline: true },
              {
                name: '📅 Account Age',
                value: \`<t:\${Math.floor(member.user.createdTimestamp / 1000)}:R>\`,
                inline: true
              }
            ],
            {
              author: { name: '✨ NEW MEMBER  •  GxY Hosting || Utility' },
              thumbnail: member.user.displayAvatarURL({ dynamic: true })
            }
          );

          await channel.send({ content: \`<@\${member.id}>\`, embeds: [embed] });
        }
      }
    } catch (err) {
      console.error('Welcome / invite event error:', err.message);
    }
  }
};
`
);

writeFileSafe(
  'events/guildMemberRemove.js',
  `const { Events } = require('discord.js');
const { InviteStat } = require('../utils/models');

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member, client) {
    try {
      const joinedDoc = await InviteStat.findOne({
        guildId: member.guild.id,
        userId: member.id
      }).lean();

      if (joinedDoc?.invitedBy) {
        await InviteStat.findOneAndUpdate(
          { guildId: member.guild.id, userId: joinedDoc.invitedBy },
          { $inc: { leaves: 1 } },
          { upsert: true }
        );
      }

      await client.refreshGuildInvites(member.guild);
    } catch (err) {
      console.error('Member leave invite tracking error:', err.message);
    }
  }
};
`
);

// 5. messageCreate.js with ,i / ,invites and ,mc / ,membercount + styled embeds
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

    // Auto-clear AFK when user sends a message
    const authorStatus = await UserStatus.findOne({
      guildId: message.guild.id,
      userId: message.author.id
    }).catch(() => null);

    if (authorStatus?.afkReason && !message.content.startsWith(\`\${prefix}afk\`)) {
      const since = authorStatus.afkSince;
      authorStatus.afkReason = null;
      authorStatus.afkSince = null;
      await authorStatus.save().catch(() => {});

      const backEmbed = client.bwLightEmbed(
        '✨ Welcome Back',
        [
          client.brand.line,
          \`<@\${message.author.id}> is no longer **AFK**.\`,
          client.brand.line
        ].join('\\n'),
        since ? [{ name: '⏱️ Away Since', value: \`<t:\${Math.floor(since / 1000)}:R>\`, inline: true }] : []
      );
      await message.reply({ embeds: [backEmbed] }).catch(() => {});
    }

    // Notify when someone pings an AFK or Busy user
    if (message.mentions.users.size > 0) {
      for (const [, mentionedUser] of message.mentions.users) {
        if (mentionedUser.bot || mentionedUser.id === message.author.id) continue;
        const st = await UserStatus.findOne({
          guildId: message.guild.id,
          userId: mentionedUser.id
        }).lean().catch(() => null);

        if (st?.afkReason) {
          const notice = client.bwEmbed(
            \`💤 \${mentionedUser.username} is AFK\`,
            \`\${client.brand.line}\\n> \${st.afkReason}\\n\${client.brand.line}\`,
            st.afkSince
              ? [{ name: '⏱️ Since', value: \`<t:\${Math.floor(st.afkSince / 1000)}:R>\`, inline: true }]
              : []
          );
          await message.reply({ embeds: [notice] }).catch(() => {});
        } else if (st?.busyReason) {
          const notice = client.bwLightEmbed(
            \`🔴 \${mentionedUser.username} is Busy\`,
            \`\${client.brand.line}\\n> \${st.busyReason}\\n\${client.brand.line}\`,
            st.busySince
              ? [{ name: '⏱️ Since', value: \`<t:\${Math.floor(st.busySince / 1000)}:R>\`, inline: true }]
              : []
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
          [
            client.brand.line,
            \`Prefix: \\\`\${prefix}\\\`  •  Slash commands (\\\`/\\\`) also active\`,
            client.brand.line
          ].join('\\n'),
          [
            {
              name: '📊 Stats & Info',
              value: [
                \`• \\\`\${prefix}i\\\` / \\\`\${prefix}invites [@user]\\\` — Check invite count\`,
                \`• \\\`\${prefix}mc\\\` / \\\`\${prefix}membercount\\\` — Server member count\`,
                \`• \\\`\${prefix}ping\\\` • \\\`\${prefix}serverinfo\\\` • \\\`\${prefix}userinfo [@user]\\\`\`
              ].join('\\n'),
              inline: false
            },
            {
              name: '💤 Status & Utility',
              value: [
                \`• \\\`\${prefix}afk [reason]\\\` • \\\`\${prefix}busy [reason]\\\` • \\\`\${prefix}unbusy\\\`\`,
                \`• \\\`\${prefix}plans\\\` • \\\`\${prefix}warranty check <id>\\\`\`
              ].join('\\n'),
              inline: false
            },
            {
              name: '🛡️ Moderation & Admin',
              value: [
                \`• \\\`\${prefix}warn @user <reason>\\\` • \\\`\${prefix}timeout @user <10m|1h|1d> [reason]\\\`,
                \`• \\\`\${prefix}removetimeout @user\\\` • \\\`\${prefix}kick @user\\\` • \\\`\${prefix}ban @user\\\`,
                \`• \\\`\${prefix}setprefix <symbol>\\\` (Admin)\`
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
        return message.reply({
          embeds: [
            client.bwLightEmbed(
              '⚙️ Prefix Updated',
              [
                client.brand.line,
                \`Server command prefix is now \\\`\${nextPrefix}\\\`.\`,
                client.brand.line
              ].join('\\n')
            )
          ]
        });
      }

      if (cmdName === 'afk' || cmdName === 'busy') {
        if (!modCmd) return;
        const reason = args.join(' ') || null;
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { reason }), client);
      }

      if (cmdName === 'unbusy') {
        if (!modCmd) return;
        return modCmd.execute(mockPrefixInteraction(message, 'unbusy'), client);
      }

      if (cmdName === 'kick' || cmdName === 'ban' || cmdName === 'removetimeout') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const reason = args.filter((a) => !/^<@!?\\d+>$/.test(a)).join(' ') || null;
        if (!target) {
          return message.reply(\`❌ Mention a user: \\\`\${prefix}\${cmdName} @user [reason]\\\`\`);
        }
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { target, reason }), client);
      }

      if (cmdName === 'timeout') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const restArgs = args.filter((a) => !/^<@!?\\d+>$/.test(a));
        const duration = restArgs.shift() || null;
        const reason = restArgs.join(' ') || null;
        if (!target || !duration) {
          return message.reply(\`❌ Usage: \\\`\${prefix}timeout @user <10m|1h|1d> [reason]\\\`\`);
        }
        return modCmd.execute(
          mockPrefixInteraction(message, 'timeout', { target, duration, reason }),
          client
        );
      }

      if (cmdName === 'warn') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const reason = args.filter((a) => !/^<@!?\\d+>$/.test(a)).join(' ') || null;
        if (!target || !reason) {
          return message.reply(\`❌ Usage: \\\`\${prefix}warn @user <reason>\\\`\`);
        }
        return modCmd.execute(mockPrefixInteraction(message, 'warn', { target, reason }), client);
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
`
);

// 6. Polish embeds across plans.js, ticketpanel.js, warranty.js, vouch.js, utility.js & mod.js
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
      '💎 GxY Hosting  —  Plans & Packages',
      [
        client.brand.line,
        'High-contrast infrastructure & custom Discord engineering with dedicated support.',
        client.brand.line
      ].join('\\n'),
      [
        {
          name: '🤖 Custom Discord Bots',
          value: [
            '• **Starter** — Tickets, moderation, welcome & custom commands',
            '• **Studio** — MongoDB persistence, economy, leveling, music & UI',
            '• **Warranty** — Full setup + **4-Month Bug-Fix Warranty**'
          ].join('\\n'),
          inline: false
        },
        {
          name: '⚡ 24/7 Bot Hosting',
          value: '• Node.js & Python\\n• Auto-restart & uptime\\n• MongoDB ready',
          inline: true
        },
        {
          name: '🌐 Website Hosting',
          value: '• Custom domain & SSL\\n• Fast global delivery\\n• Portfolios & stores',
          inline: true
        }
      ],
      {
        author: { name: '⚡ OFFICIAL PLANS  •  GxY Hosting || Utility' },
        thumbnail: interaction.guild?.iconURL?.({ dynamic: true }) || client.user.displayAvatarURL()
      }
    );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('gxy_plans_order_bot')
        .setLabel('Order Custom Bot')
        .setEmoji('🤖')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('gxy_plans_order_host')
        .setLabel('Order Hosting')
        .setEmoji('⚡')
        .setStyle(ButtonStyle.Primary)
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
    desc: 'Tailored Discord bot development with persistent database support'
  },
  bot_hosting: {
    label: 'Discord Bot Hosting',
    emoji: '⚡',
    prefix: 'bot-host',
    isOrder: true,
    desc: '24/7 uptime cloud hosting for Node.js & Python bots'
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
    desc: 'Bug fixes, updates, warranty claims, or technical help'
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

  const detailLines =
    typeKey === 'custom_bot'
      ? '• **Features** — Tickets, moderation, music, leveling, etc.\\n• **Budget & Timeline** — Target budget & delivery window\\n• **References** — Links or examples (optional)'
      : typeKey === 'warranty_support'
        ? '• **Order / Warranty ID** — Run \\\`,warranty check <id>\\\` if needed\\n• **Issue** — Clear summary of what needs attention'
        : '• **Stack / Project** — Node.js, Python, HTML/JS, or domain\\n• **Duration** — Monthly or quarterly plan';

  const embed = client.bwEmbed(
    \`\${info.emoji} \${info.label}\`,
    [
      client.brand.line,
      \`Private ticket opened for <@\${user.id}> with **GxY Hosting || Utility**.\`,
      client.brand.line
    ].join('\\n'),
    [{ name: '📝 Request Details', value: detailLines, inline: false }],
    {
      variant: 'dark',
      author: { name: '🎫 TICKET DESK  •  GxY Hosting' }
    }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('gxy_ticket_close')
      .setLabel('Close & Save Transcript')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );

  const pingText = staffRoleId ? \`<@\${user.id}>  <@&\${staffRoleId}>\` : \`<@\${user.id}>\`;
  await channel.send({ content: pingText, embeds: [embed], components: [row] });

  await client.sendLog(
    guild,
    '🎫 Ticket Opened',
    \`**Client:** <@\${user.id}> (\\\`\${user.tag}\\\`)\\n**Service:** \\\`\${info.label}\\\`\\n**Channel:** \${channel}\`,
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
      '🎫 GxY Hosting  —  Client & Support Desk',
      [
        client.brand.line,
        'Select a service below to open a private 1-on-1 ticket with our team.',
        client.brand.line
      ].join('\\n'),
      [
        {
          name: '🚀 Orders',
          value: [
            '• **Custom Discord Bot Order** — Custom features & DB storage',
            '• **Discord Bot Hosting** — 24/7 cloud runtime for Node.js & Python',
            '• **Website Hosting** — Fast static & dynamic deployments'
          ].join('\\n'),
          inline: false
        },
        {
          name: '🛡️ Support',
          value: '• **Warranty & Technical Support** — Bug fixes, updates & claims',
          inline: false
        }
      ],
      {
        author: { name: '📌 CLIENT DESK  •  GxY Hosting || Utility' },
        thumbnail: interaction.guild.iconURL({ dynamic: true }) || client.user.displayAvatarURL()
      }
    );

    const menu = new StringSelectMenuBuilder()
      .setCustomId('gxy_ticket_select')
      .setPlaceholder('Select a GxY Hosting service...')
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
      content: \`✅ Ticket panel posted in \${target}.\`,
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
      await interaction.reply({ content: '🔒 Archiving transcript and closing channel in **5 seconds**...' });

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
              '📑 Ticket Closed & Archived',
              \`\${client.brand.line}\\nTranscript attached below.\\n\${client.brand.line}\`,
              [
                { name: '📁 Channel', value: \`\\\`\${interaction.channel.name}\\\`\`, inline: true },
                { name: '🔒 Closed By', value: \`<@\${interaction.user.id}>\`, inline: true },
                { name: '📝 Topic', value: interaction.channel.topic || 'N/A', inline: false }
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
    author: { name: '🛡️ WARRANTY PASS  •  GxY Hosting || Utility' },
    title:
      titleOverride ||
      (active ? \`✅ Active Warranty  —  \${record.orderId}\` : \`⌛ Expired Warranty  —  \${record.orderId}\`),
    description: \`\${client.brand.line}\\nOfficial coverage record for **GxY Hosting || Utility**.\\n\${client.brand.line}\`,
    fields: [
      { name: '🔑 Order ID', value: \`\\\`\${record.orderId}\\\`\`, inline: true },
      { name: '👤 Client', value: \`<@\${record.userId}>\`, inline: true },
      {
        name: '📌 Status',
        value: active ? \`🟢 \\\`ACTIVE\\\`  •  \${daysLeft}d left\` : '🔴 \`EXPIRED\`',
        inline: true
      },
      { name: '🛠️ Service', value: \`\\\`\${record.service}\\\`\`, inline: false },
      { name: '📅 Valid Until', value: \`<t:\${expUnix}:F>  (<t:\${expUnix}:R>)\`, inline: false }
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
        '🛡️ Warranty Issued',
        \`**Order ID:** \\\`\${orderId}\\\`\\n**Client:** <@\${targetUser.id}>\\n**Service:** \\\`\${service}\\\`\\n**Duration:** \\\`\${days}d\\\`\`,
        client.bwTheme.white
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(record, client, \`✅ Warranty Issued  —  \${record.orderId}\`)]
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
        \`**Order ID:** \\\`\${existing.orderId}\\\`\\n**Added:** \\\`+\${extraDays}d\\\`\\n**By:** <@\${interaction.user.id}>\`,
        client.bwTheme.silver
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(updated, client, \`➕ Warranty Extended (+\${extraDays}d)\`)]
      });
    }
  }
};
`
);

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
      \`\${client.brand.line}\\n> "\${review}"\\n\${client.brand.line}\`,
      [
        { name: '👤 Client', value: \`<@\${interaction.user.id}>\`, inline: true },
        { name: '🛠️ Service', value: \`\\\`\${service}\\\`\`, inline: true },
        { name: '⭐ Rating', value: \`\\\`\${stars}/5\\\`\`, inline: true }
      ],
      {
        author: {
          name: \`🌟 VERIFIED REVIEW #\${totalVouches}  •  GxY Hosting\`,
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

writeFileSafe(
  'commands/utility/utility.js',
  `const {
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
        \`\${client.brand.line}\\nLive latency & runtime metrics.\\n\${client.brand.line}\`,
        [
          { name: '📡 Gateway Ping', value: \`\\\`\${Math.max(0, client.ws.ping)}ms\\\`\`, inline: true },
          {
            name: '⏱️ Uptime',
            value: \`\\\`\${Math.floor(uptimeSec / 3600)}h \${Math.floor((uptimeSec % 3600) / 60)}m\\\`\`,
            inline: true
          },
          { name: '⌨️ Prefix', value: \`\\\`\${client.defaultPrefix || ','}\\\`\`, inline: true }
        ],
        { author: { name: '📊 STATUS  •  GxY Hosting || Utility' } }
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'serverinfo') {
      const { guild } = interaction;
      const embed = client.bwEmbed(
        \`🏛️ \${guild.name}\`,
        \`\${client.brand.line}\\nServer identity & creation details.\\n\${client.brand.line}\`,
        [
          { name: '👑 Owner', value: \`<@\${guild.ownerId}>\`, inline: true },
          { name: '👥 Members', value: \`\\\`\${guild.memberCount}\\\`\`, inline: true },
          { name: '📅 Created', value: \`<t:\${Math.floor(guild.createdTimestamp / 1000)}:R>\`, inline: true }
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
        \`👤 \${user.tag}\`,
        \`\${client.brand.line}\\nAccount & server membership overview.\\n\${client.brand.line}\`,
        [
          { name: '🆔 User ID', value: \`\\\`\${user.id}\\\`\`, inline: true },
          { name: '🎂 Created', value: \`<t:\${Math.floor(user.createdTimestamp / 1000)}:R>\`, inline: true },
          {
            name: '📥 Joined',
            value: member ? \`<t:\${Math.floor(member.joinedTimestamp / 1000)}:R>\` : '\`N/A\`',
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
        \`📢 \${title}\`,
        \`\${client.brand.line}\\n\${message}\\n\${client.brand.line}\`,
        [],
        { author: { name: '📣 ANNOUNCEMENT  •  GxY Hosting || Utility' } }
      );

      await target.send({ embeds: [embed] });
      return interaction.reply({
        content: \`✅ Announcement posted in \${target}.\`,
        flags: MessageFlags.Ephemeral
      });
    }
  }
};
`
);

writeFileSafe(
  'commands/moderation/mod.js',
  `const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { UserStatus, Warning } = require('../../utils/models');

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
          \`<@\${interaction.user.id}> is now **AFK** — sending a message clears this automatically.\`,
          client.brand.line
        ].join('\\n'),
        [
          { name: '📝 Reason', value: \`> \${reason}\`, inline: false },
          { name: '⏱️ Since', value: \`<t:\${Math.floor(now / 1000)}:R>\`, inline: true }
        ],
        {
          author: { name: \`💤 \${interaction.user.tag}\`, iconURL: interaction.user.displayAvatarURL() }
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
          \`<@\${interaction.user.id}> is now **Busy** — pings will notify senders.\`,
          client.brand.line
        ].join('\\n'),
        [
          { name: '📝 Note', value: \`> \${reason}\`, inline: false },
          { name: '⏱️ Since', value: \`<t:\${Math.floor(now / 1000)}:R>\`, inline: true }
        ],
        {
          author: { name: \`🔴 \${interaction.user.tag}\`, iconURL: interaction.user.displayAvatarURL() }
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
          \`<@\${interaction.user.id}> is now available again.\`,
          client.brand.line
        ].join('\\n'),
        [],
        {
          author: { name: \`🟢 \${interaction.user.tag}\`, iconURL: interaction.user.displayAvatarURL() }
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
      await targetMember.kick(\`\${reason} (by \${interaction.user.tag})\`);

      await client.sendLog(
        guild,
        '👢 Member Kicked',
        \`**Target:** <@\${targetUser.id}> (\\\`\${targetUser.tag}\\\`)\\n**Moderator:** <@\${interaction.user.id}>\\n**Reason:** \${reason}\`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '👢 Member Kicked',
        \`\${client.brand.line}\\nRemoved **\${targetUser.tag}** from **\${guild.name}**.\\n\${client.brand.line}\`,
        [
          { name: '👤 User', value: \`<@\${targetUser.id}> (\\\`\${targetUser.id}\\\`)\`, inline: true },
          { name: '🛡️ Moderator', value: \`<@\${interaction.user.id}>\`, inline: true },
          { name: '📝 Reason', value: \`> \${reason}\`, inline: false }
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
      await guild.members.ban(targetUser.id, { reason: \`\${reason} (by \${interaction.user.tag})\` });

      await client.sendLog(
        guild,
        '🔨 Member Banned',
        \`**Target:** <@\${targetUser.id}> (\\\`\${targetUser.tag}\\\`)\\n**Moderator:** <@\${interaction.user.id}>\\n**Reason:** \${reason}\`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '🔨 Member Banned',
        \`\${client.brand.line}\\nBanned **\${targetUser.tag}** from **\${guild.name}**.\\n\${client.brand.line}\`,
        [
          { name: '👤 User', value: \`<@\${targetUser.id}> (\\\`\${targetUser.id}\\\`)\`, inline: true },
          { name: '🛡️ Moderator', value: \`<@\${interaction.user.id}>\`, inline: true },
          { name: '📝 Reason', value: \`> \${reason}\`, inline: false }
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

      await targetMember.timeout(durationMs, \`\${reason} (by \${interaction.user.tag})\`);
      const untilUnix = Math.floor((Date.now() + durationMs) / 1000);

      await client.sendLog(
        guild,
        '⏳ Member Timed Out',
        \`**Target:** <@\${targetUser.id}>\\n**Duration:** \\\`\${rawDuration}\\\`\\n**Moderator:** <@\${interaction.user.id}>\\n**Reason:** \${reason}\`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '⏳ Member Timed Out',
        \`\${client.brand.line}\\nApplied a temporary timeout to <@\${targetUser.id}>.\\n\${client.brand.line}\`,
        [
          { name: '⏱️ Duration', value: \`\\\`\${rawDuration}\\\`\`, inline: true },
          { name: '⌛ Expires', value: \`<t:\${untilUnix}:R>\`, inline: true },
          { name: '🛡️ Moderator', value: \`<@\${interaction.user.id}>\`, inline: true },
          { name: '📝 Reason', value: \`> \${reason}\`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'removetimeout') {
      if (!targetMember) {
        return interaction.reply({ content: '❌ Member not found in this server.', flags: MessageFlags.Ephemeral });
      }
      await targetMember.timeout(null, \`\${reason} (by \${interaction.user.tag})\`);

      await client.sendLog(
        guild,
        '🔓 Timeout Removed',
        \`**Target:** <@\${targetUser.id}>\\n**Moderator:** <@\${interaction.user.id}>\\n**Reason:** \${reason}\`,
        client.bwTheme.white
      );

      const embed = client.bwLightEmbed(
        '🔓 Timeout Removed',
        \`\${client.brand.line}\\nCleared active timeout for <@\${targetUser.id}>.\\n\${client.brand.line}\`,
        [
          { name: '🛡️ Moderator', value: \`<@\${interaction.user.id}>\`, inline: true },
          { name: '📝 Reason', value: \`> \${reason}\`, inline: false }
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
        \`**Target:** <@\${targetUser.id}> (Total Warns: \\\`\${warnCount}\\\`)\\n**Moderator:** <@\${interaction.user.id}>\\n**Reason:** \${reason}\`,
        client.bwTheme.silver
      );

      const embed = client.bwEmbed(
        '⚠️ Official Warning Issued',
        \`\${client.brand.line}\\n<@\${targetUser.id}> has received a formal warning.\\n\${client.brand.line}\`,
        [
          { name: '🔢 Total Warnings', value: \`\\\`#\${warnCount}\\\`\`, inline: true },
          { name: '🛡️ Moderator', value: \`<@\${interaction.user.id}>\`, inline: true },
          { name: '📝 Reason', value: \`> \${reason}\`, inline: false }
        ]
      );
      return interaction.reply({ embeds: [embed] });
    }
  }
};
`
);

console.log('\n🎉 Added ,i / ,invites, ,mc / ,membercount, invite tracking & styled emojis + lines across embeds!');