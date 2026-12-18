const fs = require('fs');
const path = require('path');

const ROOT_DIR = process.cwd();
const CLEAN_DUPES = process.argv.includes('--clean-dupes');

const REQUIRED_DIRS = [
  'commands',
  'commands/admin',
  'commands/moderation',
  'commands/utility',
  'events',
  'utils'
];

// Duplicate / leftover filenames or patterns to clean up only when --clean-dupes is passed
const DUPLICATE_PATTERNS = [
  / \(\d+\)\.[^.]+$/i,             // e.g. file (1).js, index (2).js
  / - copy(\.[^.]+)?$/i,           // e.g. file - copy.js
  /^copy of /i                     // e.g. Copy of mod.js
];

const STARTER_FILES = {
  '.gitignore': `node_modules/
.env
.env.*
npm-debug.log*
`,

  '.env.example': `DISCORD_TOKEN=your_bot_token_here
CLIENT_ID=your_application_id_here
GUILD_ID=your_test_guild_id_here
MONGO_URI=your_mongodb_connection_string_here
DEFAULT_PREFIX=!
SYNC_COMMANDS=false
CLEAR_GUILD_COMMANDS=false
PORT=10000
`,

  'utils/prefixStore.js': `const mongoose = require('mongoose');

const DEFAULT_PREFIX = process.env.DEFAULT_PREFIX || '!';
const prefixCache = new Map();

function getCollection() {
  const db = mongoose.connection?.db;
  if (!db) return null;
  return db.collection('guildconfigs');
}

async function loadPrefixesFromMongo() {
  prefixCache.clear();
  const collection = getCollection();
  if (!collection) {
    console.warn('[PrefixStore]: MongoDB not ready yet; using default prefix:', DEFAULT_PREFIX);
    return prefixCache;
  }

  try {
    const docs = await collection.find({}).toArray();
    for (const doc of docs) {
      const guildId = doc?.guildId || doc?._id;
      const prefix = doc?.prefix || doc?.settings?.prefix;
      if (guildId && typeof prefix === 'string' && prefix.trim().length > 0) {
        prefixCache.set(String(guildId), prefix.trim());
      }
    }
    console.log(\`✅ Loaded \${prefixCache.size} guild prefixes from MongoDB\`);
  } catch (err) {
    console.error('[PrefixStore]: Failed to load prefixes:', err);
  }

  return prefixCache;
}

function getPrefix(guildId) {
  if (!guildId) return DEFAULT_PREFIX;
  return prefixCache.get(String(guildId)) || DEFAULT_PREFIX;
}

async function setPrefix(guildId, newPrefix) {
  if (!guildId) throw new Error('Missing guildId');
  const cleanPrefix = String(newPrefix || '').trim();
  if (!cleanPrefix || cleanPrefix.length > 10) {
    throw new Error('Prefix must be between 1 and 10 characters');
  }

  const id = String(guildId);
  prefixCache.set(id, cleanPrefix);

  const collection = getCollection();
  if (collection) {
    await collection.updateOne(
      { guildId: id },
      { $set: { guildId: id, prefix: cleanPrefix, updatedAt: new Date() } },
      { upsert: true }
    );
  }

  return cleanPrefix;
}

module.exports = {
  DEFAULT_PREFIX,
  loadPrefixesFromMongo,
  getPrefix,
  setPrefix
};
`,

  'events/ready.js': `const { Events } = require('discord.js');

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    console.log(\`🚀 Logged in as \${client.user?.tag || 'GxY Hosting Utility'}\`);
  }
};
`,

  'events/interactionCreate.js': `const { Events, MessageFlags } = require('discord.js');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    const activeClient = client || interaction.client;
    if (!interaction || !interaction.isChatInputCommand()) return;

    const command = activeClient?.commands?.get(interaction.commandName);
    if (!command || typeof command.execute !== 'function') return;

    try {
      await command.execute(interaction, activeClient);
    } catch (err) {
      console.error(\`[Slash Command Error - /\${interaction.commandName}]:\`, err);
      const payload = {
        content: \`❌ Command error: \\\`\${err?.message || 'Unexpected error'}\\\`\`,
        flags: MessageFlags.Ephemeral
      };

      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(payload).catch(() => {});
      } else {
        await interaction.reply(payload).catch(() => {});
      }
    }
  }
};
`,

  'events/messageCreate.js': `const { Events, EmbedBuilder } = require('discord.js');
const { getPrefix } = require('../utils/prefixStore');

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    const activeClient = client || message.client;
    if (!message || message.author?.bot || !message.guild) return;

    const prefix = getPrefix(message.guild.id);
    if (!message.content || !message.content.startsWith(prefix)) return;

    const withoutPrefix = message.content.slice(prefix.length).trim();
    if (!withoutPrefix) return;

    const args = withoutPrefix.split(/\\s+/);
    const commandName = (args.shift() || '').toLowerCase();
    if (!commandName) return;

    const command =
      activeClient?.commands?.get(commandName) ||
      activeClient?.prefixCommands?.get(commandName);

    if (!command || typeof command.execute !== 'function') return;

    try {
      await Promise.resolve(command.execute(message, args, activeClient));
    } catch (err) {
      console.error('Prefix command error:', err);
      const errorEmbed = new EmbedBuilder()
        .setColor(activeClient?.embedColor || '#FF85A1')
        .setDescription(\`❌ Command failed: \\\`\${err?.message || 'Unexpected error'}\\\`\`);

      await message.reply({ embeds: [errorEmbed] }).catch(() => {});
    }
  }
};
`,

  'commands/utility/ping.js': `const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check bot and API latency'),

  async execute(source, argsOrClient, maybeClient) {
    const isSlash = source && typeof source.isChatInputCommand === 'function' && source.isChatInputCommand();
    const client = isSlash
      ? (argsOrClient || source.client)
      : (maybeClient || source?.client);

    const wsPing = Math.round(client?.ws?.ping ?? 0);
    const embed = new EmbedBuilder()
      .setColor(client?.embedColor || '#FF85A1')
      .setTitle('🏓 Pong!')
      .setDescription(\`WebSocket Latency: **\${wsPing}ms**\`)
      .setTimestamp();

    if (isSlash) {
      return source.reply({ embeds: [embed] }).catch(() => {});
    }
    return source.reply({ embeds: [embed] }).catch(() => {});
  }
};
`,

  'commands/moderation/mod.js': `const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags
} = require('discord.js');

function parseDurationMs(input) {
  if (!input || typeof input !== 'string') return null;
  const match = input.trim().match(/^(\\d+)\\s*(s|sec|m|min|h|hr|d|day)s?$/i);
  if (!match) return null;

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (!Number.isFinite(value) || value <= 0) return null;

  if (unit.startsWith('s')) return value * 1000;
  if (unit.startsWith('m')) return value * 60 * 1000;
  if (unit.startsWith('h')) return value * 60 * 60 * 1000;
  if (unit.startsWith('d')) return value * 24 * 60 * 60 * 1000;
  return null;
}

function extractUserId(token) {
  if (!token || typeof token !== 'string') return null;
  const mentionMatch = token.match(/^<@!?(\\d{17,20})>$/);
  if (mentionMatch) return mentionMatch[1];
  if (/^\\d{17,20}$/.test(token.trim())) return token.trim();
  return null;
}

async function resolveTargetMember(guild, rawTarget) {
  if (!guild || !rawTarget) return null;
  const userId = extractUserId(rawTarget);
  if (!userId) return null;
  return guild.members.fetch(userId).catch(() => null);
}

async function runModAction({ guild, executor, executorMember, targetMember, action, reason, durationStr, client }) {
  const safeReason =
    typeof reason === 'string' && reason.trim().length > 0
      ? reason.trim().slice(0, 450)
      : \`Action by \${executor?.tag || 'Moderator'}\`;
  const color = client?.embedColor || '#FF85A1';

  if (!targetMember) {
    return { ok: false, message: '❌ Could not find that member in this server.' };
  }
  if (targetMember.id === executor?.id) {
    return { ok: false, message: '❌ You cannot moderate yourself.' };
  }
  if (targetMember.id === guild.members.me?.id) {
    return { ok: false, message: '❌ I cannot moderate myself.' };
  }
  if (
    executorMember &&
    guild.ownerId !== executorMember.id &&
    targetMember.roles?.highest &&
    executorMember.roles?.highest &&
    targetMember.roles.highest.position >= executorMember.roles.highest.position
  ) {
    return { ok: false, message: '❌ That member has an equal or higher role than you.' };
  }
  if (!targetMember.moderatable && action !== 'warn') {
    return { ok: false, message: '❌ I do not have permission to moderate this member.' };
  }

  switch (action) {
    case 'ban': {
      await targetMember.ban({ reason: safeReason });
      return {
        ok: true,
        embed: new EmbedBuilder()
          .setColor(color)
          .setTitle('🔨 Member Banned')
          .addFields(
            { name: 'User', value: \`\${targetMember.user?.tag || targetMember.id} (\\\`\${targetMember.id}\\\`)\`, inline: true },
            { name: 'Reason', value: safeReason }
          )
          .setTimestamp()
      };
    }
    case 'kick': {
      await targetMember.kick(safeReason);
      return {
        ok: true,
        embed: new EmbedBuilder()
          .setColor(color)
          .setTitle('👢 Member Kicked')
          .addFields(
            { name: 'User', value: \`\${targetMember.user?.tag || targetMember.id} (\\\`\${targetMember.id}\\\`)\`, inline: true },
            { name: 'Reason', value: safeReason }
          )
          .setTimestamp()
      };
    }
    case 'timeout':
    case 'mute': {
      const ms = parseDurationMs(durationStr || '10m');
      if (!ms || ms > 28 * 24 * 60 * 60 * 1000) {
        return { ok: false, message: '❌ Invalid duration (use e.g. 10m, 1h, 1d).' };
      }
      await targetMember.timeout(ms, safeReason);
      return {
        ok: true,
        embed: new EmbedBuilder()
          .setColor(color)
          .setTitle('🔇 Member Timed Out')
          .addFields(
            { name: 'User', value: \`\${targetMember.user?.tag || targetMember.id} (\\\`\${targetMember.id}\\\`)\`, inline: true },
            { name: 'Duration', value: \`\\\`\${durationStr || '10m'}\\\`\`, inline: true },
            { name: 'Reason', value: safeReason }
          )
          .setTimestamp()
      };
    }
    case 'untimeout':
    case 'unmute': {
      await targetMember.timeout(null, safeReason);
      return {
        ok: true,
        embed: new EmbedBuilder()
          .setColor(color)
          .setTitle('🔊 Timeout Removed')
          .addFields(
            { name: 'User', value: \`\${targetMember.user?.tag || targetMember.id} (\\\`\${targetMember.id}\\\`)\`, inline: true },
            { name: 'Reason', value: safeReason }
          )
          .setTimestamp()
      };
    }
    case 'warn':
    default: {
      return {
        ok: true,
        embed: new EmbedBuilder()
          .setColor(color)
          .setTitle('⚠️ Member Warned')
          .addFields(
            { name: 'User', value: \`\${targetMember.user?.tag || targetMember.id} (\\\`\${targetMember.id}\\\`)\`, inline: true },
            { name: 'Reason', value: safeReason }
          )
          .setTimestamp()
      };
    }
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Moderation actions for server members')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addStringOption((opt) =>
      opt
        .setName('action')
        .setDescription('Action')
        .setRequired(true)
        .addChoices(
          { name: 'Warn', value: 'warn' },
          { name: 'Timeout', value: 'timeout' },
          { name: 'Untimeout', value: 'untimeout' },
          { name: 'Kick', value: 'kick' },
          { name: 'Ban', value: 'ban' }
        )
    )
    .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('Reason').setRequired(false))
    .addStringOption((opt) => opt.setName('duration').setDescription('Duration (e.g. 10m, 1h, 1d)').setRequired(false)),

  async execute(source, argsOrClient, maybeClient) {
    if (source && typeof source.isChatInputCommand === 'function' && source.isChatInputCommand()) {
      const interaction = source;
      const client = argsOrClient || interaction.client;
      if (!interaction.guild) {
        return interaction.reply({ content: '❌ Server-only command.', flags: MessageFlags.Ephemeral }).catch(() => {});
      }

      const action = interaction.options.getString('action', true);
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || '';
      const durationStr = interaction.options.getString('duration') || '10m';
      const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      const executorMember =
        interaction.member && typeof interaction.member.permissions !== 'undefined'
          ? interaction.member
          : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);

      const result = await runModAction({
        guild: interaction.guild,
        executor: interaction.user,
        executorMember,
        targetMember,
        action,
        reason,
        durationStr,
        client
      });

      if (!result.ok) {
        return interaction.reply({ content: result.message, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      return interaction.reply({ embeds: [result.embed] }).catch(() => {});
    }

    const message = source;
    const args = Array.isArray(argsOrClient) ? argsOrClient : [];
    const client = maybeClient || message?.client;
    if (!message || !message.guild) return;

    const member =
      message.member ||
      (await message.guild.members.fetch(message.author.id).catch(() => null));

    if (!member?.permissions?.has(PermissionFlagsBits.ModerateMembers)) {
      await message.reply('❌ You need Moderate Members permission.').catch(() => {});
      return;
    }

    const safeArgs = args.filter((item) => typeof item === 'string' && item.length > 0);
    if (safeArgs.length < 2) {
      await message.reply('❌ Usage: \`mod <warn|timeout|untimeout|kick|ban> <@user|id> [duration] [reason]\`').catch(() => {});
      return;
    }

    const action = safeArgs[0].toLowerCase();
    const rawTarget = safeArgs[1];
    const hasDuration = Boolean(parseDurationMs(safeArgs[2]));
    const durationStr = hasDuration ? safeArgs[2] : '10m';
    const reason = safeArgs.slice(hasDuration ? 3 : 2).join(' ');
    const targetMember = await resolveTargetMember(message.guild, rawTarget);

    const result = await runModAction({
      guild: message.guild,
      executor: message.author,
      executorMember: member,
      targetMember,
      action,
      reason,
      durationStr,
      client
    });

    if (!result.ok) {
      await message.reply(result.message).catch(() => {});
      return;
    }
    await message.reply({ embeds: [result.embed] }).catch(() => {});
  }
};
`
};

function scanDirectory(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      scanDirectory(full, results);
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function run() {
  const report = {
    dirsCreated: [],
    dirsExisting: [],
    filesCreated: [],
    filesExisting: [],
    duplicatesFound: [],
    duplicatesRemoved: []
  };

  for (const relDir of REQUIRED_DIRS) {
    const absDir = path.join(ROOT_DIR, relDir);
    if (!fs.existsSync(absDir)) {
      fs.mkdirSync(absDir, { recursive: true });
      report.dirsCreated.push(relDir);
    } else {
      report.dirsExisting.push(relDir);
    }
  }

  for (const [relFile, content] of Object.entries(STARTER_FILES)) {
    const absFile = path.join(ROOT_DIR, relFile);
    const parentDir = path.dirname(absFile);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    if (!fs.existsSync(absFile)) {
      fs.writeFileSync(absFile, content, 'utf8');
      report.filesCreated.push(relFile);
    } else {
      report.filesExisting.push(relFile);
    }
  }

  const allFiles = scanDirectory(ROOT_DIR);
  for (const filePath of allFiles) {
    const baseName = path.basename(filePath);
    const relPath = path.relative(ROOT_DIR, filePath);
    const isDuplicateName = DUPLICATE_PATTERNS.some((rx) => rx.test(baseName));
    if (isDuplicateName) {
      report.duplicatesFound.push(relPath);
      if (CLEAN_DUPES) {
        fs.unlinkSync(filePath);
        report.duplicatesRemoved.push(relPath);
      }
    }
  }

  console.log('=== GxY Hosting Utility Folder Audit & Setup Report ===');
  console.log('Folders created :', report.dirsCreated.length ? report.dirsCreated.join(', ') : 'None');
  console.log('Folders existing:', report.dirsExisting.length ? report.dirsExisting.join(', ') : 'None');
  console.log('Files created   :', report.filesCreated.length ? report.filesCreated.join(', ') : 'None');
  console.log('Files existing  :', report.filesExisting.length ? report.filesExisting.join(', ') : 'None');
  console.log('Dupes detected  :', report.duplicatesFound.length ? report.duplicatesFound.join(', ') : 'None');
  if (CLEAN_DUPES) {
    console.log('Dupes removed   :', report.duplicatesRemoved.length ? report.duplicatesRemoved.join(', ') : 'None');
  } else if (report.duplicatesFound.length > 0) {
    console.log('Run with "--clean-dupes" to delete detected duplicate files.');
  }
}

run();