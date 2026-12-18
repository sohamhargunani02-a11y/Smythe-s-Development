const fs = require('fs');
const path = require('path');

const outPath = path.join(process.cwd(), 'events', 'messageCreate.js');
const code = `const { Events, PermissionFlagsBits } = require('discord.js');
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

    const authorStatus = await UserStatus.findOne({
      guildId: message.guild.id,
      userId: message.author.id
    }).catch(() => null);

    if (authorStatus?.afkReason && !message.content.startsWith(prefix + 'afk')) {
      const since = authorStatus.afkSince;
      authorStatus.afkReason = null;
      authorStatus.afkSince = null;
      await authorStatus.save().catch(() => {});

      const backEmbed = client.bwLightEmbed(
        '✨ Welcome Back',
        client.brand.line + '\\n<@' + message.author.id + '> is no longer **AFK**.\\n' + client.brand.line,
        since ? [{ name: '⏱️ Away Since', value: '<t:' + Math.floor(since / 1000) + ':R>', inline: true }] : []
      );
      await message.reply({ embeds: [backEmbed] }).catch(() => {});
    }

    if (message.mentions.users.size > 0) {
      for (const [, mentionedUser] of message.mentions.users) {
        if (mentionedUser.bot || mentionedUser.id === message.author.id) continue;
        const st = await UserStatus.findOne({
          guildId: message.guild.id,
          userId: mentionedUser.id
        }).lean().catch(() => null);

        if (st?.afkReason) {
          const notice = client.bwEmbed(
            '💤 ' + mentionedUser.username + ' is AFK',
            client.brand.line + '\\n> ' + st.afkReason + '\\n' + client.brand.line,
            st.afkSince ? [{ name: '⏱️ Since', value: '<t:' + Math.floor(st.afkSince / 1000) + ':R>', inline: true }] : []
          );
          await message.reply({ embeds: [notice] }).catch(() => {});
        } else if (st?.busyReason) {
          const notice = client.bwLightEmbed(
            '🔴 ' + mentionedUser.username + ' is Busy',
            client.brand.line + '\\n> ' + st.busyReason + '\\n' + client.brand.line,
            st.busySince ? [{ name: '⏱️ Since', value: '<t:' + Math.floor(st.busySince / 1000) + ':R>', inline: true }] : []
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
          client.brand.line + '\\nPrefix: `' + prefix + '`  •  Slash commands (`/`) also active\\n' + client.brand.line,
          [
            {
              name: '📊 Stats & Info',
              value: [
                '• `' + prefix + 'i` / `' + prefix + 'invites [@user]` — Check invites',
                '• `' + prefix + 'mc` / `' + prefix + 'membercount` — Member count',
                '• `' + prefix + 'ping` • `' + prefix + 'serverinfo` • `' + prefix + 'userinfo [@user]`'
              ].join('\\n'),
              inline: false
            },
            {
              name: '💤 Status & Utility',
              value: [
                '• `' + prefix + 'afk [reason]` • `' + prefix + 'busy [reason]` • `' + prefix + 'unbusy`',
                '• `' + prefix + 'plans` • `' + prefix + 'warranty check <id>`'
              ].join('\\n'),
              inline: false
            },
            {
              name: '🛡️ Moderation & Admin',
              value: [
                '• `' + prefix + 'warn @user <reason>` • `' + prefix + 'timeout @user <10m|1h|1d> [reason]`',
                '• `' + prefix + 'removetimeout @user` • `' + prefix + 'kick @user` • `' + prefix + 'ban @user`',
                '• `' + prefix + 'setprefix <symbol>` (Admin)'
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
          return message.reply('❌ Usage: `' + prefix + 'setprefix <1-5 chars>` (default: `,`).');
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
              client.brand.line + '\\nServer command prefix is now `' + nextPrefix + '`.\\n' + client.brand.line
            )
          ]
        });
      }

      if (cmdName === 'afk' || cmdName === 'busy') {
        if (!modCmd) return;
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { reason: args.join(' ') || null }), client);
      }

      if (cmdName === 'unbusy') {
        if (!modCmd) return;
        return modCmd.execute(mockPrefixInteraction(message, 'unbusy'), client);
      }

      if (cmdName === 'kick' || cmdName === 'ban' || cmdName === 'removetimeout') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const reason = args.filter((a) => !/^<@!?\\d+$/.test(a)).join(' ') || null;
        if (!target) {
          return message.reply('❌ Mention a user: `' + prefix + cmdName + ' @user [reason]`');
        }
        return modCmd.execute(mockPrefixInteraction(message, cmdName, { target, reason }), client);
      }

      if (cmdName === 'timeout') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const restArgs = args.filter((a) => !/^<@!?\\d+$/.test(a));
        const duration = restArgs.shift() || null;
        const reason = restArgs.join(' ') || null;
        if (!target || !duration) {
          return message.reply('❌ Usage: `' + prefix + 'timeout @user <10m|1h|1d> [reason]`');
        }
        return modCmd.execute(
          mockPrefixInteraction(message, 'timeout', { target, duration, reason }),
          client
        );
      }

      if (cmdName === 'warn') {
        if (!modCmd) return;
        const target = message.mentions.users.first() || null;
        const reason = args.filter((a) => !/^<@!?\\d+$/.test(a)).join(' ') || null;
        if (!target || !reason) {
          return message.reply('❌ Usage: `' + prefix + 'warn @user <reason>`');
        }
        return modCmd.execute(mockPrefixInteraction(message, 'warn', { target, reason }), client);
      }

      if (cmdName === 'ping' || cmdName === 'serverinfo' || cmdName === 'userinfo') {
        const utilCmd = client.commands.get('utility');
        if (!utilCmd) return;
        const targetUser = cmdName === 'userinfo' ? message.mentions.users.first() || message.author : null;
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
        return message.reply('ℹ️ Usage: `' + prefix + 'warranty check <order-id>`');
      }
    } catch (err) {
      console.error('Prefix command error:', err);
      return message.reply('❌ Error: `' + (err.message || 'Command failed') + '`').catch(() => {});
    }
  }
};
`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, code, 'utf8');
console.log('Fixed events/messageCreate.js');
