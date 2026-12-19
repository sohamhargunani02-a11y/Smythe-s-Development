const { handleGiveawayCommand } = require('../utils/giveaways');
const __warrantyPath = require('path').join(process.cwd(), 'data', 'warranty.json');
function getWarrantyData() {
  try {
    if (!require('fs').existsSync(__warrantyPath)) return { guilds: {} };
    return JSON.parse(require('fs').readFileSync(__warrantyPath, 'utf8'));
  } catch {
    return { guilds: {} };
  }
}
function saveWarrantyData(data) {
  const dir = require('path').dirname(__warrantyPath);
  if (!require('fs').existsSync(dir)) require('fs').mkdirSync(dir, { recursive: true });
  require('fs').writeFileSync(__warrantyPath, JSON.stringify(data, null, 2), 'utf8');
}
function formatRemaining(ms) {
  if (ms <= 0) return '0d 0h 0m';
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  return days + 'd ' + hours + 'h ' + mins + 'm';
}

function getClaimerDisplayRank(member, user) {
  const uname = (user?.username || member?.user?.username || "").toLowerCase();
  if (uname === "anonymouse25641") return "Founder";
  if (typeof getMemberStaffTierIndex === "function" && member) {
    const idx = getMemberStaffTierIndex(member);
    if (idx >= 0 && Array.isArray(STAFF_LADDER) && STAFF_LADDER[idx]) {
      return STAFF_LADDER[idx].name;
    }
  }
  return "Staff";
}

const fs = require('fs');
const path = require('path');
const {
  Events,
  EmbedBuilder,
  ApplicationCommandOptionType,
  PermissionFlagsBits,
  ActivityType,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const mongoose = require('mongoose');

function safeRequire(relPath, fallback) {
  try {
    return require(relPath);
  } catch (err) {
    console.warn(`[messageCreate] Optional module fallback for ${relPath}:`, err.message);
    return fallback;
  }
}

const { getPrefix, setPrefix } = safeRequire('../utils/prefixStore', {
  getPrefix: () => ',',
  setPrefix: async () => {}
});
const { generateStaffClaimCard } = safeRequire('../utils/staffCard', {
  generateStaffClaimCard: async () => null
});
const { handleTicketCloseDelivery } = safeRequire('../utils/ticketClose', {
  handleTicketCloseDelivery: async () => {}
});
const { setGuildChannel } = safeRequire('../utils/channelConfig', {
  setGuildChannel: () => {}
});

const BOT_STATUS_FILE = path.join(__dirname, '..', 'data', 'botStatus.json');
const USER_AFK_FILE = path.join(__dirname, '..', 'data', 'userAfk.json');
const TICKET_PANELS_FILE = path.join(__dirname, '..', 'data', 'ticketPanels.json');
const STAFF_STATS_FILE = path.join(__dirname, '..', 'data', 'staffStats.json');
const ACTIVE_TICKETS_FILE = path.join(__dirname, '..', 'data', 'activeTickets.json');
const SUSPENDED_STAFF_FILE = path.join(__dirname, '..', 'data', 'suspendedStaff.json');
const PING_FORBIDDEN_FILE = path.join(__dirname, '..', 'data', 'pingForbidden.json');

const pendingTicketPanelSetups = new Map();

// ==========================================
// ANIMATED EMOJI PALETTE (PURPLE & BLACK)
// ==========================================
const A_EMOJI = {
  spark: "✨",
  crown: "👑",
  ticket: "🎫",
  shield: "🛡️",
  zap: "⚡",
  alert: "⚠️",
  check: "✅",
  wave: "👋"
};

const PURPLE_THEME = {
  primary: '#1A0B2E',
  accent: '#7C3AED',
  bright: '#9333EA',
  deep: '#4C1D95',
  danger: '#581C87',
  success: '#6D28D9',
  warning: '#8B5CF6',
  silver: '#A855F7'
};

// ==========================================
// SMYTHE'S DEVELOPMENT STAFF ROLE HIERARCHY & PROTECTED USERS
// ==========================================
const BASE_STAFF_ROLE_ID = '1583501333976191120';

const STAFF_LADDER = [
  { level: 1, name: 'Trial Moderator', roleId: '1583507428945830031' },
  { level: 2, name: 'Moderator', roleId: '1583501416427823157' },
  { level: 3, name: 'Senior Moderator', roleId: '1583501480751538237' },
  { level: 4, name: 'Head Moderator', roleId: '1583501537785684098' },
  { level: 5, name: 'Staff Manager', roleId: '1583501590420131911' },
  { level: 6, name: 'Admin', roleId: '1583501659282350160' },
  { level: 7, name: 'Senior Admin', roleId: '1583501725992485015' },
  { level: 8, name: 'Lead Bot Developer', roleId: '1583501781974126772' }
];

const ALL_STAFF_ROLE_IDS = [
  BASE_STAFF_ROLE_ID,
  ...STAFF_LADDER.map((tier) => tier.roleId)
];

const PROTECTED_USER_IDS = new Set(['1369578786865287259']);
const PROTECTED_USERNAMES = new Set(['anonymouse25641']);

function getMemberStaffTierIndex(member) {
  if (!member?.roles?.cache) return -1;
  for (let i = STAFF_LADDER.length - 1; i >= 0; i--) {
    if (member.roles.cache.has(STAFF_LADDER[i].roleId)) {
      return i;
    }
  }
  return -1;
}

function ensureJsonFile(filePath, defaultContent = '{}') {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, defaultContent, 'utf8');
}

function readJson(filePath) {
  try {
    ensureJsonFile(filePath, '{}');
    return JSON.parse(fs.readFileSync(filePath, 'utf8') || '{}');
  } catch {
    return {};
  }
}

function writeJson(filePath, data) {
  try {
    ensureJsonFile(filePath, '{}');
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[JSON Store Error]:', err);
  }
}

function getSavedTicketPanelText(guildId) {
  if (!guildId) return null;
  const store = readJson(TICKET_PANELS_FILE);
  const entry = store[guildId];
  if (typeof entry === 'string' && entry.trim().length > 0) return entry.trim();
  if (entry && typeof entry.description === 'string' && entry.description.trim().length > 0) {
    return entry.description.trim();
  }
  return null;
}

function saveTicketPanelText(guildId, description) {
  if (!guildId) return;
  const store = readJson(TICKET_PANELS_FILE);
  store[guildId] = {
    description: description.trim(),
    updatedAt: Date.now()
  };
  writeJson(TICKET_PANELS_FILE, store);
}

function updateStaffRecord(guildId, userId, updater, member = null) {
  const store = readJson(STAFF_STATS_FILE);
  const key = `${guildId}:${userId}`;
  if (!store[key]) {
    store[key] = {
      claimed: 0,
      closed: 0,
      xp: 0,
      ratingSum: 0,
      ratingCount: 0,
      staffSince: member?.joinedTimestamp || Date.now()
    };
  }
  updater(store[key]);
  writeJson(STAFF_STATS_FILE, store);
  return store[key];
}

function isTicketChannel(channel) {
  if (!channel) return false;
  const tickets = readJson(ACTIVE_TICKETS_FILE);
  if (tickets[channel.id]) return true;
  const prefixes = ['order-', 'tech-', 'support-', 'warranty-', 'sub-', 'ticket-'];
  return (
    prefixes.some((p) => channel.name?.toLowerCase().startsWith(p)) ||
    Boolean(channel.topic?.toLowerCase().includes('ticket'))
  );
}

function isPingForbiddenAllowed(guildId, channelId) {
  const store = readJson(PING_FORBIDDEN_FILE);
  const entry = store[`${guildId}:${channelId}`];
  if (!entry) return false;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    delete store[`${guildId}:${channelId}`];
    writeJson(PING_FORBIDDEN_FILE, store);
    return false;
  }
  return Boolean(entry.allowed);
}

function setPingForbiddenAllowed(guildId, channelId, allowed, byId) {
  const store = readJson(PING_FORBIDDEN_FILE);
  const key = `${guildId}:${channelId}`;
  if (!allowed) {
    delete store[key];
  } else {
    store[key] = {
      allowed: true,
      byId,
      updatedAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000
    };
  }
  writeJson(PING_FORBIDDEN_FILE, store);
}

function getStaffChatChannels(guild) {
  const envIds = (process.env.STAFF_CHAT_CHANNEL_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return guild.channels.cache.filter((ch) => {
    if (!ch || !ch.permissionOverwrites) return false;
    if (envIds.includes(ch.id)) return true;
    return /staff-chat|staff-room|staff-lounge|mod-chat|staff_chat/i.test(ch.name || '');
  });
}

function isProtectedStaffUser(user, member = null) {
  if (user) {
    if (PROTECTED_USER_IDS.has(user.id)) return true;
    if (PROTECTED_USERNAMES.has((user.username || '').toLowerCase())) return true;
  }
  if (member?.roles?.cache?.some((r) => ALL_STAFF_ROLE_IDS.includes(r.id))) {
    return true;
  }
  return false;
}

function isStaffMember(member, guild, user = null) {
  if (user && (PROTECTED_USER_IDS.has(user.id) || PROTECTED_USERNAMES.has((user.username || '').toLowerCase()))) {
    return true;
  }
  if (!member) return false;
  if (guild && guild.ownerId === member.id) return true;
  if (member.roles?.cache?.some((r) => ALL_STAFF_ROLE_IDS.includes(r.id))) return true;
  if (
    member.permissions?.has(PermissionFlagsBits.Administrator) ||
    member.permissions?.has(PermissionFlagsBits.ManageChannels) ||
    member.permissions?.has(PermissionFlagsBits.ManageMessages)
  ) {
    return true;
  }
  return Boolean(
    member.roles?.cache?.some((r) => /staff|support|mod|admin|owner|helper|team/i.test(r.name))
  );
}

function canManageStaff(member, guild, user = null) {
  if (user && (PROTECTED_USER_IDS.has(user.id) || PROTECTED_USERNAMES.has((user.username || '').toLowerCase()))) {
    return true;
  }
  if (!member) return false;
  if (guild && guild.ownerId === member.id) return true;
  if (member.permissions?.has(PermissionFlagsBits.Administrator)) return true;
  const tierIdx = getMemberStaffTierIndex(member);
  return tierIdx >= 4;
}

function getBotBusyState() {
  const data = readJson(BOT_STATUS_FILE);
  return data && data.busy ? data : { busy: false };
}

function setBotBusyState(state) {
  writeJson(BOT_STATUS_FILE, state);
}

function isAdminMember(member, guild) {
  if (!member) return false;
  if (guild && guild.ownerId === member.id) return true;
  return Boolean(member.permissions?.has(PermissionFlagsBits.Administrator));
}

function buildEmbed(client, title, description, fields = [], color = null) {
  const safeColor =
    typeof color === "string" || typeof color === "number" ? color : PURPLE_THEME.accent;
  const embed = new EmbedBuilder()
    .setColor(safeColor)
    .setAuthor({
      name: "Smythe's Development™  •  Utility & Staff System",
      iconURL: client?.user?.displayAvatarURL?.({ size: 128 }) || undefined
    })
    .setFooter({ text: "Powered By GxY Hosting" })
    .setTimestamp();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  return embed;
}

async function safeReply(message, payload) {
  return message.reply(payload).catch((err) => {
    console.error('[REPLY FAIL]:', err?.code || err?.name || err?.message, err);
    return null;
  });
}

function buildTicketPanelPayload(client, customDescription = null) {
  const divider = "▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬";
  const intro =
    customDescription && customDescription.trim().length > 0
      ? customDescription.trim()
      : "Select the category below that best fits your request.\nOur team will open a **private ticket channel** and assist you shortly.";

  const embed = new EmbedBuilder()
    .setColor(PURPLE_THEME.bright)
    .setAuthor({
      name: "Smythe's Development™  •  Support & Order Desk",
      iconURL: client?.user?.displayAvatarURL?.({ size: 128 }) || undefined
    })
    .setTitle("🎫  Open a Ticket — Smythe's Development™")
    .setDescription(divider + "\n" + intro + "\n" + divider)
    .addFields(
      { name: "🛒  Order Hosting", value: "> Purchase Discord bot or website hosting with fast setup.", inline: true },
      { name: "🛠️  Technical Support", value: "> Fix bot errors, configs, deployments, or outages.", inline: true },
      { name: "💬  General Support", value: "> Ask questions, inquiries, or general assistance.", inline: true },
      { name: "🛡️  Extra Warranty", value: "> Extend or add warranty protection on your service.", inline: true },
      { name: "⚡  Extra Subscription", value: "> Add an extra slot, renewal, or plan upgrade.", inline: true },
      { name: "📌  Ticket Rules", value: "> • Explain your issue clearly\n> • Do not spam-ping staff inside tickets", inline: true }
    )
    .setFooter({ text: "Powered By GxY Hosting" })
    .setTimestamp();

  if (client?.user?.displayAvatarURL) {
    embed.setThumbnail(client.user.displayAvatarURL({ size: 256 }));
  }

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ticket_open_order").setLabel("Order Hosting").setStyle(ButtonStyle.Success).setEmoji("🛒"),
    new ButtonBuilder().setCustomId("ticket_open_support").setLabel("Technical Support").setStyle(ButtonStyle.Primary).setEmoji("🛠️"),
    new ButtonBuilder().setCustomId("ticket_open_general_support").setLabel("General Support").setStyle(ButtonStyle.Primary).setEmoji("💬")
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ticket_open_extra_warranty").setLabel("Buy Extra Warranty").setStyle(ButtonStyle.Secondary).setEmoji("🛡️"),
    new ButtonBuilder().setCustomId("ticket_open_extra_subscription").setLabel("Buy Extra Subscription").setStyle(ButtonStyle.Secondary).setEmoji("⚡")
  );

  return { embeds: [embed], components: [row1, row2] };
}

function extractSnowflake(token) {
  if (!token || typeof token !== 'string') return null;
  const match = token.match(/^(?:<@!?|<#|<@&)?(\d{17,20})>?$/);
  return match ? match[1] : null;
}

function parseDurationMs(input) {
  if (!input || typeof input !== 'string') return null;
  const match = input.trim().match(/^(\d+)(s|m|h|d|w)$/i);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const mult = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000
  }[unit];
  if (!mult || num <= 0) return null;
  return Math.min(num * mult, 28 * 24 * 60 * 60 * 1000);
}

function getWarningModel(client) {
  if (client?.models?.Warning) return client.models.Warning;
  if (mongoose.models.Warning) return mongoose.models.Warning;
  const schema = new mongoose.Schema({
    guildId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    moderatorId: { type: String, required: true },
    reason: { type: String, default: 'No reason provided' },
    createdAt: { type: Date, default: Date.now }
  });
  return mongoose.model('Warning', schema);
}

async function resolveTargetMember(guild, client, token) {
  const id = extractSnowflake(token);
  if (!id) return { id: null, user: null, member: null };
  const user = await client.users.fetch(id).catch(() => null);
  const member = await guild.members.fetch(id).catch(() => null);
  return { id, user, member };
}

function canModerateTarget(executorMember, targetMember, guild) {
  if (!targetMember) return { ok: true };
  if (targetMember.id === guild.ownerId) return { ok: false, reason: '? You cannot moderate the server owner.' };
  if (targetMember.id === executorMember.id) return { ok: false, reason: '? You cannot moderate yourself.' };
  if (guild.ownerId !== executorMember.id && executorMember.roles.highest.position <= targetMember.roles.highest.position) {
    return { ok: false, reason: '? Your highest role must be above the target member.' };
  }
  if (!targetMember.moderatable && !targetMember.kickable && !targetMember.bannable) {
    return { ok: false, reason: '? My role is not high enough to moderate that member.' };
  }
  return { ok: true };
}

async function buildPrefixInteraction(message, command, rawArgs, client) {
  const schema =
    command?.data && typeof command.data.toJSON === 'function'
      ? command.data.toJSON()
      : { name: command?.name || 'cmd', options: [] };

  const args = [...rawArgs];
  let subcommandGroup = null;
  let subcommand = null;
  let optionDefs = Array.isArray(schema.options) ? schema.options : [];

  if (optionDefs.some((o) => o.type === ApplicationCommandOptionType.SubcommandGroup)) {
    const first = (args[0] || '').toLowerCase();
    const matchedGroup = optionDefs.find(
      (o) => o.type === ApplicationCommandOptionType.SubcommandGroup && o.name.toLowerCase() === first
    );
    if (matchedGroup) {
      subcommandGroup = matchedGroup.name;
      args.shift();
      optionDefs = matchedGroup.options || [];
    }
  }

  const subcommands = optionDefs.filter((o) => o.type === ApplicationCommandOptionType.Subcommand);
  if (subcommands.length > 0) {
    const first = (args[0] || '').toLowerCase();
    const matchedSub =
      subcommands.find((o) => o.name.toLowerCase() === first) ||
      subcommands.find((o) => o.name.toLowerCase().startsWith(first) && first.length > 0);
    if (!matchedSub) {
      return { usageError: `? Missing or invalid subcommand. Available: ${subcommands.map((s) => `\`${s.name}\``).join(', ')}` };
    }
    subcommand = matchedSub.name;
    args.shift();
    optionDefs = matchedSub.options || [];
  }

  const resolvedValues = new Map();
  let argIdx = 0;

  for (let i = 0; i < optionDefs.length; i++) {
    const opt = optionDefs[i];
    const isLastOption = i === optionDefs.length - 1;
    const token = args[argIdx];
    if (token === undefined) {
      if (opt.required) return { usageError: `? Missing required option \`${opt.name}\`.` };
      continue;
    }
    if (opt.type === ApplicationCommandOptionType.User) {
      const id = extractSnowflake(token);
      const user = id ? await client.users.fetch(id).catch(() => null) : null;
      const member = id ? await message.guild.members.fetch(id).catch(() => null) : null;
      resolvedValues.set(opt.name, { user, member });
      argIdx++;
    } else if (opt.type === ApplicationCommandOptionType.Channel) {
      const id = extractSnowflake(token);
      const ch = id ? await message.guild.channels.fetch(id).catch(() => null) : null;
      resolvedValues.set(opt.name, ch);
      argIdx++;
    } else if (opt.type === ApplicationCommandOptionType.Role) {
      const id = extractSnowflake(token);
      const role = id ? await message.guild.roles.fetch(id).catch(() => null) : null;
      resolvedValues.set(opt.name, role);
      argIdx++;
    } else if (opt.type === ApplicationCommandOptionType.Integer) {
      resolvedValues.set(opt.name, parseInt(token, 10));
      argIdx++;
    } else {
      resolvedValues.set(opt.name, isLastOption ? args.slice(argIdx).join(' ') : token);
      argIdx = isLastOption ? args.length : argIdx + 1;
    }
  }

  let replyMessage = null;
  let deferred = false;
  let replied = false;

  const sanitizePayload = (payload) => {
    if (typeof payload === 'string') return { content: payload };
    const copy = { ...(payload || {}) };
    delete copy.flags;
    delete copy.ephemeral;
    delete copy.fetchReply;
    return copy;
  };

  const mockInteraction = {
    id: message.id,
    commandName: schema.name,
    client,
    guild: message.guild,
    guildId: message.guild.id,
    channel: message.channel,
    channelId: message.channel.id,
    user: message.author,
    member: message.member,
    get deferred() { return deferred; },
    get replied() { return replied; },
    isChatInputCommand: () => true,
    inGuild: () => true,
    options: {
      getSubcommandGroup: () => subcommandGroup,
      getSubcommand: () => subcommand,
      getString: (n) => (typeof resolvedValues.get(n) === 'string' ? resolvedValues.get(n) : null),
      getInteger: (n) => (typeof resolvedValues.get(n) === 'number' ? resolvedValues.get(n) : null),
      getUser: (n) => resolvedValues.get(n)?.user || null,
      getMember: (n) => resolvedValues.get(n)?.member || null,
      getChannel: (n) => resolvedValues.get(n) || null,
      getRole: (n) => resolvedValues.get(n) || null
    },
    async deferReply() {
      deferred = true;
      replyMessage = await safeReply(message, '? Processing...');
      return replyMessage;
    },
    async reply(payload) {
      replied = true;
      const clean = sanitizePayload(payload);
      replyMessage = replyMessage
        ? await replyMessage.edit({ content: null, ...clean }).catch((e) => { console.error('[EDIT FAIL]:', e); return replyMessage; })
        : await safeReply(message, clean);
      return replyMessage;
    },
    async editReply(payload) { return this.reply(payload); },
    async followUp(payload) { return message.channel.send(sanitizePayload(payload)).catch((e) => console.error('[FOLLOWUP FAIL]:', e)); },
    async deleteReply() { if (replyMessage) await replyMessage.delete().catch(() => {}); },
    async fetchReply() { return replyMessage; }
  };

  return { interaction: mockInteraction };
}

module.exports = {
  name: Events.MessageCreate,
  getBotBusyState,
  async execute(message, client) {
    const activeClient = client || message.client;
    if (!message || message.author?.bot || !message.guild) return;

    console.log('[MSG]', message.guild.id, message.channel.id, JSON.stringify(message.content));

    const member =
      message.member ||
      (await message.guild.members.fetch(message.author.id).catch(() => null));
    const isAdmin = isAdminMember(member, message.guild);
    const isStaff = isStaffMember(member, message.guild, message.author);

    // Ticket anti-ping guard (respects ,pingforbidden)
    if (
      isTicketChannel(message.channel) &&
      !isStaff &&
      !isAdmin &&
      !isPingForbiddenAllowed(message.guild.id, message.channel.id)
    ) {
      const rawContent = message.content || '';
      const mentionsAnyStaffRole =
        message.mentions?.roles?.some((r) => ALL_STAFF_ROLE_IDS.includes(r.id)) ||
        ALL_STAFF_ROLE_IDS.some((id) => rawContent.includes(`<@&${id}>`));
      const mentionsProtected =
        PROTECTED_USER_IDS.size > 0 &&
        [...PROTECTED_USER_IDS].some((id) => rawContent.includes(`<@${id}>`) || rawContent.includes(`<@!${id}>`));

      if (mentionsAnyStaffRole || mentionsProtected) {
        await message.delete().catch(() => {});
        const warnMsg = await message.channel
          .send(`${A_EMOJI.alert} ${message.author}, pinging staff inside a ticket is not allowed!`)
          .catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => {}), 6000);
        return;
      }
    }

    // Ticket panel interactive reply setup
    const repliedToId = message.reference?.messageId;
    if (repliedToId && pendingTicketPanelSetups.has(repliedToId)) {
      const setupData = pendingTicketPanelSetups.get(repliedToId);
      if (Date.now() > setupData.expiresAt) {
        pendingTicketPanelSetups.delete(repliedToId);
      } else if (setupData.authorId === message.author.id && setupData.channelId === message.channel.id) {
        pendingTicketPanelSetups.delete(repliedToId);
        const customText = (message.content || '').trim();
        if (customText) saveTicketPanelText(message.guild.id, customText);
        await message.channel.send(buildTicketPanelPayload(activeClient, customText)).catch(() => {});
        const promptMsg = await message.channel.messages.fetch(repliedToId).catch(() => null);
        if (promptMsg) await promptMsg.delete().catch(() => {});
        await message.delete().catch(() => {});
        return;
      }
    }

    let prefix = ',';
    try {
      prefix = getPrefix(message.guild.id) || ',';
    } catch {
      prefix = ',';
    }

    const content = message.content || '';
    const isCommand = content.startsWith(prefix);
    const args = isCommand ? content.slice(prefix.length).trim().split(/\s+/).filter(Boolean) : [];
    const cmdName = isCommand ? (args.shift() || '').toLowerCase() : '';

    if (isCommand && cmdName === 'plans') return;

    // AFK auto-clear & mentions
    const afkMap = readJson(USER_AFK_FILE);
    const authorKey = `${message.guild.id}:${message.author.id}`;
    if (afkMap[authorKey] && cmdName !== 'afk') {
      delete afkMap[authorKey];
      writeJson(USER_AFK_FILE, afkMap);
      await safeReply(message, {
        embeds: [buildEmbed(activeClient, `${A_EMOJI.wave} Welcome Back!`, `Removed your **AFK** status, ${message.author}.`)]
      });
    }

    if (message.mentions?.users?.size > 0) {
      for (const [, mentionedUser] of message.mentions.users) {
        if (mentionedUser.bot || mentionedUser.id === message.author.id) continue;
        const targetAfk = afkMap[`${message.guild.id}:${mentionedUser.id}`];
        if (!targetAfk) continue;
        await safeReply(message, {
          embeds: [buildEmbed(activeClient, `?? ${mentionedUser.username} is AFK`, `**Reason:** ${targetAfk.reason || 'AFK'}`)]
        });
      }
    }

    console.log('[CMD CHECK]',{prefix,isCommand,cmdName,busy:getBotBusyState().busy,isAdmin});
    if (!isCommand || !cmdName) return;
    const line = '\u2501'.repeat(20);

    try {
      if (cmdName === 'pingforbidden') {
        if (!isStaff && !isAdmin) return void (await safeReply(message, '? Staff/Admin only.'));
        if (!isTicketChannel(message.channel)) return void (await safeReply(message, '? Use this inside a ticket channel.'));
        const nextState = !isPingForbiddenAllowed(message.guild.id, message.channel.id);
        setPingForbiddenAllowed(message.guild.id, message.channel.id, nextState, message.author.id);
        await safeReply(message, {
          embeds: [buildEmbed(activeClient, `${A_EMOJI.zap} Ping Override  Smythe's Development`, `${line}\nStaff pings are now **${nextState ? 'ALLOWED' : 'BLOCKED'}** in ${message.channel}.\n${line}`, [], PURPLE_THEME.bright)]
        });
        return;
      }

      if (cmdName === 'suspend') {
        if (!canManageStaff(member, message.guild, message.author)) return void (await safeReply(message, '? Staff Manager / Admin only.'));
        const { user, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return void (await safeReply(message, `? Usage: \`${prefix}suspend <@user|userId> [reason]\``));
        const reason = args.slice(1).join(' ').trim() || 'Suspended from staff chat.';
        const staffChannels = getStaffChatChannels(message.guild);
        let locked = 0;
        for (const [, ch] of staffChannels) {
          if (await ch.permissionOverwrites.edit(target.id, { SendMessages: false }, `Suspended: ${reason}`).then(() => true).catch(() => false)) locked++;
        }
        const suspStore = readJson(SUSPENDED_STAFF_FILE);
        suspStore[`${message.guild.id}:${target.id}`] = { reason, byId: message.author.id, at: Date.now(), channels: staffChannels.map((c) => c.id) };
        writeJson(SUSPENDED_STAFF_FILE, suspStore);
        const embed = buildEmbed(activeClient, `${A_EMOJI.alert} Staff Suspended  Smythe's Development`, `${line}\n${target} suspended from staff chat.\n${line}`, [
          { name: '?? Channels Locked', value: `\`${locked}\``, inline: true },
          { name: '?? Reason', value: `> ${reason}`, inline: false }
        ], PURPLE_THEME.danger);
        if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
        await safeReply(message, { embeds: [embed] });
        return;
      }

      if (cmdName === 'pardon') {
        if (!canManageStaff(member, message.guild, message.author)) return void (await safeReply(message, '? Staff Manager / Admin only.'));
        const { user, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return void (await safeReply(message, `? Usage: \`${prefix}pardon <@user|userId> [reason]\``));
        const suspStore = readJson(SUSPENDED_STAFF_FILE);
        const key = `${message.guild.id}:${target.id}`;
        const ids = new Set(suspStore[key]?.channels || []);
        for (const [id] of getStaffChatChannels(message.guild)) ids.add(id);
        let restored = 0;
        for (const chId of ids) {
          const ch = message.guild.channels.cache.get(chId);
          if (ch?.permissionOverwrites && (await ch.permissionOverwrites.delete(target.id).then(() => true).catch(() => false))) restored++;
        }
        delete suspStore[key];
        writeJson(SUSPENDED_STAFF_FILE, suspStore);
        const embed = buildEmbed(activeClient, `${A_EMOJI.check} Staff Pardoned  Smythe's Development`, `${line}\n${target} restored in **${restored}** staff channel(s).\n${line}`, [], PURPLE_THEME.bright);
        if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
        await safeReply(message, { embeds: [embed] });
        return;
      }

      if (cmdName === 'setwelcomechannel' || cmdName === 'setleavechannel' || cmdName === 'setinviteschannel') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild) && !isAdmin) {
          return void (await safeReply(message, '? You need **Manage Server**.'));
        }
        const map = {
          setwelcomechannel: ['welcomeChannelId', `${A_EMOJI.spark} Welcome Channel Set`, 'welcome2.jpg'],
          setleavechannel: ['leaveChannelId', `${A_EMOJI.wave} Leave Channel Set`, 'goodbye.jpg'],
          setinviteschannel: ['invitesChannelId', `${A_EMOJI.zap} Invites Channel Set`, 'invite logs']
        };
        const [key, title, label] = map[cmdName];
        setGuildChannel(message.guild.id, key, message.channel.id);
        await safeReply(message, {
          embeds: [buildEmbed(activeClient, title, `${line}\nSet to ${message.channel} (${label}).\n${line}`, [], PURPLE_THEME.bright)]
        });
        return;
      }

      if (cmdName === 'busy') {
        if (!isAdmin) return void (await safeReply(message, '? Admins only.'));
        const reason = args.join(' ').trim() || 'Maintenance in progress.';
        setBotBusyState({ busy: true, reason, byId: message.author.id, since: Date.now() });
        activeClient.user?.setPresence({ status: 'dnd', activities: [{ name: `Busy: ${reason.slice(0, 80)}`, type: ActivityType.Playing }] });
        await safeReply(message, { embeds: [buildEmbed(activeClient, `${A_EMOJI.alert} Busy Mode  Smythe's Development`, `${line}\n> ${reason}\n${line}`, [], PURPLE_THEME.danger)] });
        return;
      }

      if (cmdName === 'unbusy') {
        if (!isAdmin) return void (await safeReply(message, '? Admins only.'));
        setBotBusyState({ busy: false });
        activeClient.user?.setPresence({ status: 'online', activities: [{ name: `Smythe's Development || ${prefix}help`, type: ActivityType.Watching }] });
        await safeReply(message, { embeds: [buildEmbed(activeClient, `${A_EMOJI.check} Online  Smythe's Development`, `${line}\nBot is back online.\n${line}`, [], PURPLE_THEME.bright)] });
        return;
      }

      const botBusy = getBotBusyState();
      if (botBusy.busy && !isAdmin) {
        await safeReply(message, { embeds: [buildEmbed(activeClient, `${A_EMOJI.alert} Bot Busy`, `> ${botBusy.reason || 'Maintenance'}`, [], PURPLE_THEME.danger)] });
        return;
      }

            if (cmdName === 'hire') {
        if (!canManageStaff(member, message.guild, message.author)) return void (await safeReply(message, '❌ Staff Manager / Admin only.'));
        const { user, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return void (await safeReply(message, `❌ Usage: \`${prefix}hire <@user|userId> [reason]\``));
        const reason = args.slice(1).join(' ').trim() || 'Welcome to the team.';
        await target.roles.add([BASE_STAFF_ROLE_ID, STAFF_LADDER[0].roleId], `Hired by ${message.author.tag}: ${reason}`);
        updateStaffRecord(message.guild.id, target.id, (r) => { r.staffSince = Date.now(); }, target);
        const embed = buildEmbed(
          activeClient,
          "\uD83D\uDC51  Staff Hired — Smythe's Development\u2122",
          line + "\n<@" + target.id + "> has officially joined the staff roster.\n" + line,
          [
            { name: "\uD83D\uDC64  Member", value: target.user.tag + " (`" + target.id + "`)", inline: true },
            { name: "\uD83C\uDF96\uFE0F  Assigned Rank", value: "**" + STAFF_LADDER[0].name + "** (Tier 1)", inline: true },
            { name: "\uD83D\uDEE1\uFE0F  Hired By", value: "<@" + message.author.id + ">", inline: true },
            { name: "\uD83D\uDCDD  Notes", value: "> " + reason, inline: false }
          ],
          PURPLE_THEME.bright
        );
        if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
        await safeReply(message, { embeds: [embed] });
        return;
      }

      if (cmdName === 'promote') {
        if (!canManageStaff(member, message.guild, message.author)) return void (await safeReply(message, '❌ Staff Manager / Admin only.'));
        const { user, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return void (await safeReply(message, `❌ Usage: \`${prefix}promote <@user|userId> [reason]\``));
        const reason = args.slice(1).join(' ').trim() || 'Strong performance & activity.';
        const idx = getMemberStaffTierIndex(target);
        if (idx === -1) {
          await target.roles.add([BASE_STAFF_ROLE_ID, STAFF_LADDER[0].roleId]);
          const embed = buildEmbed(
            activeClient,
            "\u2728  Staff Promoted — Smythe's Development\u2122",
            line + "\n<@" + target.id + "> was inducted onto the staff ladder.\n" + line,
            [
              { name: "\uD83D\uDC64  Member", value: target.user.tag + " (`" + target.id + "`)", inline: true },
              { name: "\uD83D\uDCC8  Rank Change", value: "Unranked \u2192 **" + STAFF_LADDER[0].name + "**", inline: true },
              { name: "\uD83D\uDEE1\uFE0F  By", value: "<@" + message.author.id + ">", inline: true },
              { name: "\uD83D\uDCDD  Reason", value: "> " + reason, inline: false }
            ],
            PURPLE_THEME.bright
          );
          if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
          return void (await safeReply(message, { embeds: [embed] }));
        }
        if (idx >= STAFF_LADDER.length - 1) return void (await safeReply(message, 'ℹ️ Already at the highest staff rank.'));
        const prev = STAFF_LADDER[idx];
        const next = STAFF_LADDER[idx + 1];
        await target.roles.remove(prev.roleId).catch(() => {});
        await target.roles.add([BASE_STAFF_ROLE_ID, next.roleId]);
        const embed = buildEmbed(
          activeClient,
          "\u2728  Staff Promoted — Smythe's Development\u2122",
          line + "\n<@" + target.id + "> moved up the hierarchy.\n" + line,
          [
            { name: "\uD83D\uDC64  Member", value: target.user.tag + " (`" + target.id + "`)", inline: true },
            { name: "\uD83D\uDCC8  Rank Change", value: prev.name + " \u2192 **" + next.name + "**", inline: true },
            { name: "\uD83D\uDEE1\uFE0F  By", value: "<@" + message.author.id + ">", inline: true },
            { name: "\uD83D\uDCDD  Reason", value: "> " + reason, inline: false }
          ],
          PURPLE_THEME.bright
        );
        if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
        await safeReply(message, { embeds: [embed] });
        return;
      }

      if (cmdName === 'demote') {
        if (!canManageStaff(member, message.guild, message.author)) return void (await safeReply(message, '❌ Staff Manager / Admin only.'));
        const { user, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return void (await safeReply(message, `❌ Usage: \`${prefix}demote <@user|userId> [reason]\``));
        const reason = args.slice(1).join(' ').trim() || 'Administrative adjustment.';
        const idx = getMemberStaffTierIndex(target);
        if (idx <= 0) return void (await safeReply(message, '❌ Cannot demote further (use fire to remove staff).'));
        const prev = STAFF_LADDER[idx];
        const next = STAFF_LADDER[idx - 1];
        await target.roles.remove(prev.roleId).catch(() => {});
        await target.roles.add([BASE_STAFF_ROLE_ID, next.roleId]);
        const embed = buildEmbed(
          activeClient,
          "\u26A0\uFE0F  Staff Demoted — Smythe's Development\u2122",
          line + "\n<@" + target.id + "> has been adjusted down a tier.\n" + line,
          [
            { name: "\uD83D\uDC64  Member", value: target.user.tag + " (`" + target.id + "`)", inline: true },
            { name: "\uD83D\uDCC9  Rank Change", value: prev.name + " \u2192 **" + next.name + "**", inline: true },
            { name: "\uD83D\uDEE1\uFE0F  By", value: "<@" + message.author.id + ">", inline: true },
            { name: "\uD83D\uDCDD  Reason", value: "> " + reason, inline: false }
          ],
          PURPLE_THEME.danger
        );
        if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
        await safeReply(message, { embeds: [embed] });
        return;
      }

      if (cmdName === 'fire') {
        if (!canManageStaff(member, message.guild, message.author)) return void (await safeReply(message, '❌ Staff Manager / Admin only.'));
        const { user, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return void (await safeReply(message, `❌ Usage: \`${prefix}fire <@user|userId> [reason]\``));
        const reason = args.slice(1).join(' ').trim() || 'Removed from staff roster.';
        const idx = getMemberStaffTierIndex(target);
        const prevRank = idx >= 0 ? STAFF_LADDER[idx].name : 'Staff';
        const held = ALL_STAFF_ROLE_IDS.filter((id) => target.roles.cache.has(id));
        if (held.length) await target.roles.remove(held, `Fired by ${message.author.tag}: ${reason}`);
        const embed = buildEmbed(
          activeClient,
          "\uD83D\uDEA8  Staff Terminated — Smythe's Development\u2122",
          line + "\n<@" + target.id + "> has been removed from all staff roles.\n" + line,
          [
            { name: "\uD83D\uDC64  Member", value: target.user.tag + " (`" + target.id + "`)", inline: true },
            { name: "\uD83D\uDCCB  Previous Rank", value: prevRank + " (`" + held.length + "` roles)", inline: true },
            { name: "\uD83D\uDEE1\uFE0F  Actioned By", value: "<@" + message.author.id + ">", inline: true },
            { name: "\uD83D\uDCDD  Reason", value: "> " + reason, inline: false }
          ],
          PURPLE_THEME.danger
        );
        if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
        await safeReply(message, { embeds: [embed] });
        return;
      }

      if (cmdName === 'claim') {
        if (!isTicketChannel(message.channel) || !isStaffMember(member, message.guild, message.author)) return;
        const activeTickets = readJson(ACTIVE_TICKETS_FILE);
        const info = activeTickets[message.channel.id] || { channelId: message.channel.id, guildId: message.guild.id, openedAt: Date.now() };
        info.claimedBy = message.author.id;
        activeTickets[message.channel.id] = info;
        writeJson(ACTIVE_TICKETS_FILE, activeTickets);
        const stats = updateStaffRecord(message.guild.id, message.author.id, (r) => { r.claimed += 1; r.xp += 150; }, member);
        const card = await generateStaffClaimCard({ user: message.author, member, claimed: stats.claimed, closed: stats.closed, rating: 'N/A', tenureDays: 1, xp: stats.xp, isAdmin });
        await message.delete().catch(() => {});
        const embed = buildEmbed(activeClient, `${A_EMOJI.ticket} Ticket Claimed  Smythe's Development`, `${line}\nHandled by ${message.author}.\n${line}`, [], PURPLE_THEME.primary);
        if (card) embed.setImage('attachment://gxy-staff-claim.png');
        await message.channel.send({ content: `${message.author}`, embeds: [embed], files: card ? [card] : [] }).catch((e) => console.error('[CLAIM SEND FAIL]:', e));
        return;
      }

      if (cmdName === 'close') {
        if (!isTicketChannel(message.channel) || !isStaffMember(member, message.guild, message.author)) return;
        const reason = args.join(' ').trim() || 'Resolved by staff.';
        const activeTickets = readJson(ACTIVE_TICKETS_FILE);
        const info = activeTickets[message.channel.id] || {};
        delete activeTickets[message.channel.id];
        writeJson(ACTIVE_TICKETS_FILE, activeTickets);
        await handleTicketCloseDelivery({ client: activeClient, channel: message.channel, ticketInfo: info, closedById: message.author.id, closeReason: reason });
        await message.channel.send({ embeds: [buildEmbed(activeClient, `${A_EMOJI.shield} Closing Ticket`, `Reason: ${reason}`)] }).catch(() => {});
        setTimeout(() => message.channel.delete().catch(() => {}), 5000);
        return;
      }

      if (cmdName === 'setupticketpanel' || cmdName === 'stp') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) return;
        const prompt = await safeReply(message, '?? Reply to this message with the ticket panel text.');
        if (prompt) pendingTicketPanelSetups.set(prompt.id, { guildId: message.guild.id, channelId: message.channel.id, authorId: message.author.id, expiresAt: Date.now() + 300000 });
        return;
      }

      if (cmdName === 'ticketpanel' || cmdName === 'tp') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) return;
        await message.channel.send(buildTicketPanelPayload(activeClient, getSavedTicketPanelText(message.guild.id))).catch((e) => console.error('[PANEL FAIL]:', e));
        return;
      }

      if (cmdName === 'lock' || cmdName === 'l') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageChannels)) return;
        await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false });
        await safeReply(message, { embeds: [buildEmbed(activeClient, '?? Channel Locked', `${message.channel} locked.`)] });
        return;
      }

      if (cmdName === 'unlock' || cmdName === 'ul') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageChannels)) return;
        await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: null });
        await safeReply(message, { embeds: [buildEmbed(activeClient, '?? Channel Unlocked', `${message.channel} unlocked.`)] });
        return;
      }

      if (cmdName === 'slowmode' || cmdName === 'sm') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageChannels)) return;
        const sec = parseInt(args[0], 10);
        if (Number.isNaN(sec) || sec < 0 || sec > 21600) return void (await safeReply(message, '? 0-21600'));
        await message.channel.setRateLimitPerUser(sec);
        await safeReply(message, { embeds: [buildEmbed(activeClient, '?? Slowmode', `Set to **${sec}s**.`)] });
        return;
      }

      if (cmdName === 'nuke') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageChannels)) return;
        const cloned = await message.channel.clone();
        await message.channel.delete().catch(() => {});
        await cloned.send({ embeds: [buildEmbed(activeClient, '?? Channel Nuked', `Recreated by ${message.author}.`)] }).catch(() => {});
        return;
      }

      if (cmdName === 'kick' || cmdName === 'ban') {
        const isBan = cmdName === 'ban';
        const perm = isBan ? PermissionFlagsBits.BanMembers : PermissionFlagsBits.KickMembers;
        if (!member?.permissions?.has(perm)) return;
        const { id, member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!id) return;
        if (target) {
          const check = canModerateTarget(member, target, message.guild);
          if (!check.ok) return void (await safeReply(message, check.reason));
        }
        const reason = args.slice(1).join(' ').trim() || 'No reason provided';
        if (isBan) await message.guild.members.ban(id, { reason });
        else if (target) await target.kick(reason);
        await safeReply(message, { embeds: [buildEmbed(activeClient, isBan ? 'Banned' : 'Kicked', `<@${id}>  ${reason}`)] });
        return;
      }

      if (cmdName === 'unban') {
        if (!member?.permissions?.has(PermissionFlagsBits.BanMembers)) return;
        const id = extractSnowflake(args[0]);
        if (!id) return;
        await message.guild.members.unban(id);
        await safeReply(message, { embeds: [buildEmbed(activeClient, '??? Unbanned', `<@${id}>`)] });
        return;
      }

      if (cmdName === 'timeout' || cmdName === 'mute') {
        if (!member?.permissions?.has(PermissionFlagsBits.ModerateMembers)) return;
        const { member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return;
        const ms = parseDurationMs(args[1]) || 600000;
        await target.timeout(ms, args.slice(2).join(' ') || 'Timeout');
        await safeReply(message, { embeds: [buildEmbed(activeClient, '?? Timed Out', `${target}`)] });
        return;
      }

      if (cmdName === 'untimeout' || cmdName === 'removetimeout' || cmdName === 'rto' || cmdName === 'unmute') {
        if (!member?.permissions?.has(PermissionFlagsBits.ModerateMembers)) return;
        const { member: target } = await resolveTargetMember(message.guild, activeClient, args[0]);
        if (!target) return;
        await target.timeout(null);
        await safeReply(message, { embeds: [buildEmbed(activeClient, '?? Timeout Removed', `${target}`)] });
        return;
      }

      if (cmdName === 'warn') {
        if (!member?.permissions?.has(PermissionFlagsBits.ModerateMembers)) return;
        const targetId = extractSnowflake(args[0]);
        if (!targetId) return;
        const Warning = getWarningModel(activeClient);
        await Warning.create({ guildId: message.guild.id, userId: targetId, moderatorId: message.author.id, reason: args.slice(1).join(' ') || 'Warned' });
        await safeReply(message, { embeds: [buildEmbed(activeClient, 'Warned', `<@${targetId}>`)] });
        return;
      }

      if (cmdName === 'purge' || cmdName === 'clear') {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageMessages)) return;
        const count = parseInt(args[0], 10);
        if (Number.isNaN(count) || count < 1 || count > 100) return;
        await message.delete().catch(() => {});
        const deleted = await message.channel.bulkDelete(count, true);
        const m = await message.channel.send(`?? Deleted **${deleted.size}**.`).catch(() => null);
        if (m) setTimeout(() => m.delete().catch(() => {}), 3500);
        return;
      }

      if (cmdName === 'ping') {
        await safeReply(message, { embeds: [buildEmbed(activeClient, `${A_EMOJI.zap} Pong  Smythe's Development`, `WS: \`${Math.round(activeClient.ws.ping)}ms\``)] });
        return;
      }

      if (cmdName === 'afk') {
        afkMap[authorKey] = { reason: args.join(' ').trim() || 'AFK', since: Date.now() };
        writeJson(USER_AFK_FILE, afkMap);
        await safeReply(message, { embeds: [buildEmbed(activeClient, 'AFK Set', `${message.author} is now AFK.`)] });
        return;
      }

            if (cmdName === 'membercount' || cmdName === 'mc') {
        const g = message.guild;
        await g.members.fetch().catch(() => {});
        const total = g.memberCount;
        const members = g.members.cache;
        const humans = members.filter((m) => !m.user.bot).size;
        const bots = members.filter((m) => m.user.bot).size;
        const lineDiv = '\u2501'.repeat(20);

        const embed = buildEmbed(
          activeClient,
          "\uD83D\uDC65  Member Count \u2014 " + g.name,
          lineDiv + "\nLive member breakdown for **" + g.name + "**.\n" + lineDiv,
          [
            { name: "\uD83D\uDCCA  Total Members", value: "**" + total + "**", inline: true },
            { name: "\uD83D\uDC64  Humans", value: "**" + humans + "**", inline: true },
            { name: "\uD83E\uDD16  Bots", value: "**" + bots + "**", inline: true }
          ],
          PURPLE_THEME.bright
        );
        const icon = g.iconURL({ size: 256 });
        if (icon) embed.setThumbnail(icon);
        await safeReply(message, { embeds: [embed] });
        return;
      }

      // --- Warranty & Subscription Gate ---
      const __wData = getWarrantyData();
      const __wEntry = (__wData.guilds && __wData.guilds[message.guild.id]) || null;
      const __wNow = Date.now();
      const __wActive = __wEntry && __wEntry.expiresAt > __wNow;
      const __wLine = '\u2501'.repeat(20);

      // ,claim <code> (code redemption; plain ,claim falls through to ticket claim)
      if (cmdName === 'claim' && args[0]) {
        const code = args[0].trim();
        if (code === 'BasicWarrantyPlan') {
          if (__wEntry && Array.isArray(__wEntry.usedCodes) && __wEntry.usedCodes.includes('BasicWarrantyPlan')) {
            const alreadyEmbed = buildEmbed(
              activeClient,
              "\u26A0\uFE0F  Code Already Redeemed",
              __wLine + "\n**BasicWarrantyPlan** is already active on this server.\n" + __wLine,
              [{ name: "\u23F3  Time Remaining", value: "**" + formatRemaining(__wEntry.expiresAt - __wNow) + "**", inline: true }],
              PURPLE_THEME.danger
            );
            await safeReply(message, { embeds: [alreadyEmbed] });
            return;
          }
          const expiresAt = (__wActive ? __wEntry.expiresAt : __wNow) + (30 * 24 * 60 * 60 * 1000);
          __wData.guilds[message.guild.id] = {
            plan: 'Basic Warranty Plan',
            expiresAt,
            claimedBy: message.author.id,
            claimedAt: __wNow,
            usedCodes: [...((__wEntry && __wEntry.usedCodes) || []), 'BasicWarrantyPlan']
          };
          saveWarrantyData(__wData);
          const okEmbed = buildEmbed(
            activeClient,
            "\u2705  Warranty Activated \u2014 GxY Hosting",
            __wLine + "\nCode **BasicWarrantyPlan** redeemed successfully!\n" + __wLine,
            [
              { name: "\uD83D\uDEE1\uFE0F  Plan", value: "**Basic Warranty Plan** (1 Month)", inline: true },
              { name: "\u23F3  Remaining", value: "**" + formatRemaining(expiresAt - __wNow) + "**", inline: true },
              { name: "\uD83D\uDC64  Claimed By", value: "<@" + message.author.id + ">", inline: true }
            ],
            PURPLE_THEME.bright
          );
          await safeReply(message, { embeds: [okEmbed] });
          return;
        } else {
          await safeReply(message, '\u274C Invalid warranty code.');
          return;
        }
      }

      if (cmdName === 'warrantyleft') {
        if (!__wActive) {
          const expEmbed = buildEmbed(
            activeClient,
            "\uD83D\uDEA8  Warranty Expired",
            __wLine + "\nThe Warranty Is Over buy by joining **GxY Hosting** and opening a Ticket.\n" + __wLine,
            [{ name: "\uD83D\uDEE1\uFE0F  Status", value: "**Expired / Not Active**", inline: true }],
            PURPLE_THEME.danger
          );
          await safeReply(message, { embeds: [expEmbed] });
          return;
        }
        const rem = __wEntry.expiresAt - __wNow;
        const wEmbed = buildEmbed(
          activeClient,
          "\uD83D\uDEE1\uFE0F  Warranty Status \u2014 Smythe's Development\u2122",
          __wLine + "\nYour server warranty is currently **active**.\n" + __wLine,
          [
            { name: "\uD83D\uDCCB  Plan", value: "**" + (__wEntry.plan || 'Basic Warranty Plan') + "**", inline: true },
            { name: "\u23F3  Time Remaining", value: "**" + formatRemaining(rem) + "**", inline: true },
            { name: "\uD83D\uDCC5  Expires", value: "<t:" + Math.floor(__wEntry.expiresAt / 1000) + ":R>", inline: true }
          ],
          PURPLE_THEME.bright
        );
        await safeReply(message, { embeds: [wEmbed] });
        return;
      }

      if (cmdName === 'subscription') {
        const subEmbed = buildEmbed(
          activeClient,
          "\u26A1  Subscription Status \u2014 Smythe's Development\u2122",
          __wLine + "\nNo subscription active right now.\n" + __wLine,
          [{ name: "\uD83D\uDCCC  How to Activate", value: "> Join **GxY Hosting** and open a ticket to purchase a subscription.", inline: false }],
          PURPLE_THEME.accent
        );
        await safeReply(message, { embeds: [subEmbed] });
        return;
      }

      if (await handleGiveawayCommand(message, cmdName, args)) return;
      if (cmdName === 'activewarranty') {
        const isAuthorized =
          message.author.id === '1369578786865287259' ||
          (message.author.username || '').toLowerCase() === 'anonymouse25641';
        if (!isAuthorized) {
          return;
        }

        const secretCode = (args[0] || '').trim();
        const durationRaw = args.slice(1).join(' ').trim();
        if (secretCode !== 'WarrantyActiveForSmythe' || !durationRaw) {
          await message.delete().catch(() => {});
          await message.channel.send('\u274C Usage: `' + prefix + 'activewarranty <secretcode> <duration>` (e.g. `2 month`).');
          return;
        }

        const match = durationRaw.match(/^(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|mon|month|months|y|yr|yrs|year|years)$/i);
        if (!match) {
          await message.delete().catch(() => {});
          await message.channel.send('\u274C Invalid duration. Examples: `1 month`, `2 months`, `15 days`, `1 year`.');
          return;
        }

        const amount = parseFloat(match[1]);
        const unit = match[2].toLowerCase();
        let unitMs = 0;
        let unitLabel = unit;
        if (/^(s|sec|secs|second|seconds)$/.test(unit)) { unitMs = 1000; unitLabel = amount === 1 ? 'second' : 'seconds'; }
        else if (/^(m|min|mins|minute|minutes)$/.test(unit)) { unitMs = 60 * 1000; unitLabel = amount === 1 ? 'minute' : 'minutes'; }
        else if (/^(h|hr|hrs|hour|hours)$/.test(unit)) { unitMs = 60 * 60 * 1000; unitLabel = amount === 1 ? 'hour' : 'hours'; }
        else if (/^(d|day|days)$/.test(unit)) { unitMs = 24 * 60 * 60 * 1000; unitLabel = amount === 1 ? 'day' : 'days'; }
        else if (/^(w|wk|wks|week|weeks)$/.test(unit)) { unitMs = 7 * 24 * 60 * 60 * 1000; unitLabel = amount === 1 ? 'week' : 'weeks'; }
        else if (/^(mo|mon|month|months)$/.test(unit)) { unitMs = 30 * 24 * 60 * 60 * 1000; unitLabel = amount === 1 ? 'month' : 'months'; }
        else if (/^(y|yr|yrs|year|years)$/.test(unit)) { unitMs = 365 * 24 * 60 * 60 * 1000; unitLabel = amount === 1 ? 'year' : 'years'; }

        const addMs = Math.round(amount * unitMs);
        const prettyDuration = amount + ' ' + unitLabel;
        const baseTime = __wActive ? __wEntry.expiresAt : __wNow;
        const newExpiresAt = baseTime + addMs;

        __wData.guilds[message.guild.id] = {
          plan: 'Extended Warranty Plan',
          expiresAt: newExpiresAt,
          claimedBy: message.author.id,
          claimedAt: __wNow,
          usedCodes: (__wEntry && Array.isArray(__wEntry.usedCodes)) ? __wEntry.usedCodes : []
        };
        saveWarrantyData(__wData);

        await message.delete().catch(() => {});

        const reactivatedEmbed = buildEmbed(
          activeClient,
          "\u2705  Warranty Reactivated \u2014 GxY Hosting",
          __wLine + "\nThe warranty is **active again** for **" + prettyDuration + "**.\nAll bot commands are now unlocked.\n" + __wLine,
          [
            { name: "\uD83D\uDEE1\uFE0F  Status", value: "**Active**", inline: true },
            { name: "\u23F3  Added Duration", value: "**" + prettyDuration + "**", inline: true },
            { name: "\uD83D\uDCC5  Expires", value: "<t:" + Math.floor(newExpiresAt / 1000) + ":R>", inline: true },
            { name: "\uD83D\uDC64  Activated By", value: "<@" + message.author.id + ">", inline: false }
          ],
          PURPLE_THEME.bright
        );
        if (activeClient?.user?.displayAvatarURL) {
          reactivatedEmbed.setThumbnail(activeClient.user.displayAvatarURL({ size: 256 }));
        }
        await message.channel.send({ embeds: [reactivatedEmbed] });
        return;
      }

      if (cmdName === 'warrantyend') {
        if ((message.author.username || '').toLowerCase() !== 'anonymouse25641') {
          return;
        }

        const prevUsed = (__wEntry && Array.isArray(__wEntry.usedCodes)) ? __wEntry.usedCodes : [];
        __wData.guilds[message.guild.id] = {
          plan: (__wEntry && __wEntry.plan) || 'Warranty',
          expiresAt: 0,
          endedBy: message.author.id,
          endedAt: __wNow,
          usedCodes: prevUsed
        };
        saveWarrantyData(__wData);

        const endEmbed = buildEmbed(
          activeClient,
          "\uD83D\uDEA8  Warranty Terminated \u2014 GxY Hosting",
          __wLine + "\nThe server warranty has been **ended instantly**.\nAll bot commands are now locked until renewed.\n" + __wLine,
          [
            { name: "\uD83D\uDEE1\uFE0F  Status", value: "**Expired / Ended**", inline: true },
            { name: "\uD83D\uDD12  Commands", value: "**Locked**", inline: true },
            { name: "\uD83D\uDC64  Ended By", value: "<@" + message.author.id + ">", inline: false }
          ],
          PURPLE_THEME.danger
        );
        if (activeClient?.user?.displayAvatarURL) {
          endEmbed.setThumbnail(activeClient.user.displayAvatarURL({ size: 256 }));
        }
        await safeReply(message, { embeds: [endEmbed] });
        return;
      }

      // Block ALL other commands if warranty is expired / not active
      if (!__wActive) {
        const expiredGateEmbed = buildEmbed(
          activeClient,
          "\uD83D\uDEA8  Warranty Expired \u2014 Smythe's Development\u2122",
          __wLine + "\n**The Warranty Is Over.**\nAll bot commands are temporarily locked until your warranty is renewed.\n" + __wLine,
          [
            { name: "\uD83D\uDEE1\uFE0F  Status", value: "**Expired / Inactive**", inline: true },
            { name: "\uD83D\uDD12  Commands", value: "**Locked**", inline: true },
            { name: "\uD83C\uDFAB  How to Renew", value: "> Join **GxY Hosting** and open a **Ticket** to purchase a new warranty or subscription plan.", inline: false }
          ],
          PURPLE_THEME.danger
        );
        if (activeClient?.user?.displayAvatarURL) {
          expiredGateEmbed.setThumbnail(activeClient.user.displayAvatarURL({ size: 256 }));
        }
        await safeReply(message, { embeds: [expiredGateEmbed] });
        return;
      }

if (cmdName === "help" || cmdName === "h") {
        const helpEmbed = buildEmbed(
          activeClient,
          "✨  Smythe's Development™ — Command Deck",
          line + "\n**Active Prefix:** `" + prefix + "`  •  **Theme:** Purple & Black\n" + line,
          [
            {
              name: "🛡️  Moderation & Channel Control",
              value: [
                "> `" + prefix + "lock` / `" + prefix + "l` — Lock current channel",
                "> `" + prefix + "unlock` / `" + prefix + "ul` — Unlock current channel",
                "> `" + prefix + "kick <@user> [reason]` • `" + prefix + "ban <@user> [reason]` • `" + prefix + "unban <id>`",
                "> `" + prefix + "timeout <@user> <10m|1h|1d>` • `" + prefix + "rto <@user>`",
                "> `" + prefix + "warn <@user> <reason>` • `" + prefix + "purge <1-100>` • `" + prefix + "slowmode <sec>` • `" + prefix + "nuke`"
              ].join("\n"),
              inline: false
            },
            {
              name: "👑  Staff Management",
              value: [
                "> `" + prefix + "hire <@user>` — Hire as Trial Moderator",
                "> `" + prefix + "promote <@user>` • `" + prefix + "demote <@user>` • `" + prefix + "fire <@user> [reason]`",
                "> `" + prefix + "suspend <@user> [reason]` — Lock staff out of staff chat",
                "> `" + prefix + "pardon <@user> [reason]` — Lift staff chat suspension"
              ].join("\n"),
              inline: false
            },
            {
              name: "🎫  Ticket & Setup Commands",
              value: [
                "> `" + prefix + "stp` / `" + prefix + "tp` — Setup or post ticket panel",
                "> `" + prefix + "claim` • `" + prefix + "close [reason]` • `" + prefix + "pingforbidden`",
                "> `" + prefix + "setwelcomechannel` • `" + prefix + "setleavechannel` • `" + prefix + "setinviteschannel`"
              ].join("\n"),
              inline: false
            },
            {
              name: "⚡  Utility & System",
              value: [
                "> `" + prefix + "ping` • `" + prefix + "afk [reason]` • `" + prefix + "busy [reason]` • `" + prefix + "unbusy`"
              ].join("\n"),
              inline: false
            }
          ],
          PURPLE_THEME.bright
        );
        if (activeClient?.user?.displayAvatarURL) {
          helpEmbed.setThumbnail(activeClient.user.displayAvatarURL({ size: 256 }));
        }
        await safeReply(message, { embeds: [helpEmbed] });
        return;
      }

      const aliasMap = { i: 'stats', invites: 'stats' };
      const command = activeClient?.commands?.get(aliasMap[cmdName] || cmdName);
      if (!command || typeof command.execute !== 'function') return;
      const adapted = await buildPrefixInteraction(message, command, args, activeClient);
      if (adapted.usageError) return void (await safeReply(message, adapted.usageError));
      await Promise.resolve(command.execute(adapted.interaction, activeClient));
    } catch (err) {
      console.error('Prefix command error:', err);
      await safeReply(message, { embeds: [buildEmbed(activeClient, '? Error', `\`${err?.message || 'Unexpected error'}\``, [], PURPLE_THEME.danger)] });
    }
  }
};