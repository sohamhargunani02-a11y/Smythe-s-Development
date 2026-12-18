require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const {
  Client,
  Collection,
  GatewayIntentBits,
  EmbedBuilder,
  REST,
  Routes
} = require('discord.js');
const mongoose = require('mongoose');
const { loadPrefixesFromMongo, DEFAULT_PREFIX } = require('./utils/prefixStore');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildInvites
  ]
});

client.commands = new Collection();
client.snipes = new Map();
client.guildInvites = new Map();
client.defaultPrefix = DEFAULT_PREFIX || ',';
client.embedColor = '#FF85A1';

client.bwTheme = {
  primary: '#FF85A1',
  accent: '#FF85A1',
  silver: '#C0C0C0',
  white: '#F8F9FA',
  black: '#111214',
  dark: '#1E1F22',
  success: '#2ECC71',
  warning: '#F1C40F',
  danger: '#E74C3C',
  info: '#3498DB'
};

client.brand = {
  name: 'GxY Hosting || Utility',
  line: '━━━━━━━━━━━━━━━━━━━━',
  footer: 'Powered By GxY Hosting',
  accent: '#FF85A1',
  silver: '#C0C0C0'
};

client.envConfig = {
  staffRoleId: process.env.STAFF_ROLE_ID || null,
  catOrdersId: process.env.CAT_ORDERS_ID || process.env.ORDERS_CATEGORY_ID || null,
  catSupportId: process.env.CAT_SUPPORT_ID || process.env.SUPPORT_CATEGORY_ID || null,
  transcriptsChannelId: process.env.TRANSCRIPTS_CHANNEL_ID || process.env.TRANSCRIPT_CHANNEL_ID || null,
  reviewsChannelId: process.env.REVIEWS_CHANNEL_ID || process.env.VOUCH_CHANNEL_ID || null,
  logsChannelId: process.env.LOGS_CHANNEL_ID || process.env.LOG_CHANNEL_ID || null
};

function resolveSafeColor(candidate, fallback) {
  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return candidate;
  }
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    }
    if (trimmed.length > 0 && !trimmed.startsWith('[')) {
      return trimmed;
    }
  }
  return fallback;
}

client.bwEmbed = (title, description, fields = [], color = null) => {
  const defaultColor = client.brand?.accent || client.embedColor || '#FF85A1';
  const finalColor = resolveSafeColor(color, defaultColor);

  const embed = new EmbedBuilder()
    .setColor(finalColor)
    .setFooter({ text: client.brand?.footer || 'Powered By GxY Hosting' })
    .setTimestamp();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  return embed;
};

client.bwLightEmbed = (title, description, fields = [], color = null) => {
  const defaultColor = client.bwTheme?.white || client.bwTheme?.silver || '#F8F9FA';
  const finalColor = resolveSafeColor(color, defaultColor);

  const embed = new EmbedBuilder()
    .setColor(finalColor)
    .setFooter({ text: client.brand?.footer || 'Powered By GxY Hosting' })
    .setTimestamp();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  return embed;
};

// Invite cache helper so guildMemberAdd / guildMemberRemove always work cleanly
client.refreshGuildInvites = async (guild) => {
  try {
    if (!guild || !guild.invites || typeof guild.invites.fetch !== 'function') {
      return new Map();
    }
    const fetched = await guild.invites.fetch().catch(() => null);
    if (!fetched) {
      return client.guildInvites.get(guild.id) || new Map();
    }
    const snapshot = new Map();
    for (const [code, inv] of fetched) {
      snapshot.set(code, {
        code,
        uses: inv.uses || 0,
        inviterId: inv.inviter?.id || null
      });
    }
    client.guildInvites.set(guild.id, snapshot);
    return snapshot;
  } catch (err) {
    console.warn('[refreshGuildInvites Warning]:', err.message);
    return client.guildInvites.get(guild.id) || new Map();
  }
};

let models = {};
const modelsUtilPath = path.join(__dirname, 'utils', 'models.js');
if (fs.existsSync(modelsUtilPath)) {
  try {
    models = require(modelsUtilPath) || {};
    client.models = models;
  } catch (err) {
    console.error('[Models Util Load Warning]:', err.message);
  }
}

client.sendLog = async (guild, title, description, color = null) => {
  try {
    if (!guild) return;
    let logChannelId = client.envConfig?.logsChannelId || null;

    if (models?.GuildConfig) {
      const cfg = await models.GuildConfig.findOne({ guildId: guild.id }).lean().catch(() => null);
      if (cfg?.logsChannelId) logChannelId = cfg.logsChannelId;
    }

    if (!logChannelId) return;
    const channel =
      guild.channels.cache.get(logChannelId) ||
      (await guild.channels.fetch(logChannelId).catch(() => null));

    if (!channel || typeof channel.send !== 'function') return;

    const logColor = resolveSafeColor(color, client.bwTheme?.silver || '#C0C0C0');
    const logEmbed = new EmbedBuilder()
      .setColor(logColor)
      .setTitle(title || '📋 Server Log')
      .setDescription(description || '')
      .setFooter({ text: client.brand?.footer || 'Powered By GxY Hosting' })
      .setTimestamp();

    await channel.send({ embeds: [logEmbed] }).catch(() => {});
  } catch (err) {
    console.error('[sendLog Error]:', err.message);
  }
};

const embedUtilPath = path.join(__dirname, 'utils', 'embed.js');
if (fs.existsSync(embedUtilPath)) {
  try {
    const embedUtil = require(embedUtilPath);
    if (typeof embedUtil === 'function') {
      embedUtil(client);
    } else if (embedUtil && typeof embedUtil === 'object') {
      if (embedUtil.bwTheme) client.bwTheme = { ...client.bwTheme, ...embedUtil.bwTheme };
      if (embedUtil.theme) client.bwTheme = { ...client.bwTheme, ...embedUtil.theme };
      if (embedUtil.brand) client.brand = { ...client.brand, ...embedUtil.brand };
      if (typeof embedUtil.bwEmbed === 'function') client.bwEmbed = embedUtil.bwEmbed;
      if (typeof embedUtil.bwLightEmbed === 'function') client.bwLightEmbed = embedUtil.bwLightEmbed;
      if (typeof embedUtil.sendLog === 'function') client.sendLog = embedUtil.sendLog;
      if (typeof embedUtil.attach === 'function') embedUtil.attach(client);
      if (typeof embedUtil.init === 'function') embedUtil.init(client);
    }
  } catch (err) {
    console.error('[Embed Util Load Warning]:', err.message);
  }
}

// Keep-alive HTTP server
const port = process.env.PORT || 10000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('GxY Hosting Utility is alive!');
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.warn(`[Keep-Alive Warning]: Port ${port} already in use, continuing.`);
    return;
  }
  console.error('[Keep-Alive Server Error]:', err);
});

server.listen(port, () => {
  console.log(`Keep-alive server listening on port ${port}`);
});

// Recursively load commands from ./commands (excluding removed 'plans')
function loadCommands(dir) {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) return;

  const entries = fs.readdirSync(fullPath, { withFileTypes: true });
  for (const entry of entries) {
    const relPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      loadCommands(relPath);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      try {
        const cmd = require(path.join(__dirname, relPath));
        const cmdName = cmd?.data?.name || cmd?.name;
        if (cmdName === 'plans') continue;
        if (cmdName && typeof cmd.execute === 'function') {
          client.commands.set(cmdName, cmd);
        }
      } catch (err) {
        console.error(`[Command Load Error] ${relPath}:`, err);
      }
    }
  }
  if (dir === 'commands') {
    console.log(`📦 Loaded ${client.commands.size} prefix modules:`, [...client.commands.keys()].join(', '));
  }
}

function loadEvents(dir) {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) return;

  const files = fs.readdirSync(fullPath).filter((f) => f.endsWith('.js'));
  for (const file of files) {
    try {
      const event = require(path.join(fullPath, file));
      if (!event?.name || typeof event.execute !== 'function') continue;

      if (event.once) {
        client.once(event.name, (...args) => event.execute(...args, client));
      } else {
        client.on(event.name, (...args) => event.execute(...args, client));
      }
    } catch (err) {
      console.error(`[Event Load Error] ${file}:`, err);
    }
  }
}

client.on('messageDelete', (msg) => {
  if (!msg?.guild || msg.author?.bot) return;
  client.snipes.set(msg.channel.id, {
    content: msg.content || '[Attachment / Embed]',
    authorTag: msg.author?.tag || msg.author?.username || 'Unknown',
    authorAvatar: msg.author?.displayAvatarURL?.({ size: 128 }) || null,
    attachment: msg.attachments?.first()?.proxyURL || null,
    deletedAt: Date.now()
  });
});

async function purgeOldSlashCommandsIfRequested() {
  if (process.env.CLEAR_SLASH_COMMANDS !== 'true') return;
  const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
  const clientId = process.env.CLIENT_ID || process.env.APPLICATION_ID;
  if (!token || !clientId) return;

  try {
    const rest = new REST({ version: '10' }).setToken(token);
    await rest.put(Routes.applicationCommands(clientId), { body: [] });
    if (process.env.GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(clientId, process.env.GUILD_ID), { body: [] });
    }
    console.log('🧹 Cleared all Discord slash commands (prefix-only mode active)');
  } catch (err) {
    console.error('[Slash Cleanup Error]:', err.message);
  }
}

async function start() {
  try {
    const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (mongoUri) {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
      console.log('✅ Connected to MongoDB');
      await loadPrefixesFromMongo();
    } else {
      console.warn('⚠️ No MONGO_URI found in environment');
    }

    loadCommands('commands');
    loadEvents('events');
    await purgeOldSlashCommandsIfRequested();

    const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
    if (!token) {
      throw new Error('Missing DISCORD_TOKEN in environment');
    }

    await client.login(token);
  } catch (err) {
    console.error('❌ Fatal startup error:', err);
    process.exit(1);
  }
}

process.on('unhandledRejection', (err) => {
  console.error('[Unhandled Rejection]:', err);
});

process.on('uncaughtException', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.warn('[Keep-Alive Warning]: Port already in use, continuing.');
    return;
  }
  console.error('[Uncaught Exception]:', err);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.once(sig, async () => {
    try {
      await client.destroy();
    } catch {}
    process.exit(0);
  });
}

start();