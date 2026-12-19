const { handleTicketButton } = require('../utils/ticketPanel');
const fs = require('fs');
const path = require('path');
const {
  Events,
  MessageFlags,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const { getBotBusyState } = require('./messageCreate');
const { generateStaffClaimCard } = require('../utils/staffCard');
const { handleTicketCloseDelivery } = require('../utils/ticketClose');

const STAFF_STATS_FILE = path.join(__dirname, '..', 'data', 'staffStats.json');
const ACTIVE_TICKETS_FILE = path.join(__dirname, '..', 'data', 'activeTickets.json');
const PING_STAFF_COOLDOWN_FILE = path.join(__dirname, '..', 'data', 'pingStaffCooldowns.json');

const PING_COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3 hours

const FOUNDER_USER_ID = '1369578786865287259';
const FOUNDER_USERNAME = 'anonymouse25641';

const ALL_STAFF_ROLE_IDS = [
  '1580945728178749594', // Base Staff
  '1580944931604930671', // Trial Moderator
  '1580944876940300451', // Moderator
  '1580944800729927801', // Senior Moderator
  '1580944724833861703', // Head Moderator
  '1580944264677036032', // Staff Manager
  '1580944380045303869', // Admin
  '1580944149035618377', // Senior Admin
  '1580944085999554641'  // Lead Bot Developer
];

const TICKET_TYPES = {
  ticket_open_order: { label: 'Order Hosting', prefix: 'order', emoji: '🛒' },
  ticket_open_support: { label: 'Technical Support', prefix: 'tech', emoji: '🛠️' },
  ticket_open_general_support: { label: 'General Support', prefix: 'support', emoji: '💬' },
  ticket_open_extra_warranty: { label: 'Buy Extra Warranty', prefix: 'warranty', emoji: '🛡️' },
  ticket_open_extra_subscription: { label: 'Buy Extra Subscription', prefix: 'sub', emoji: '⚡' }
};

const processingTicketOpen = new Set();

function readJson(filePath) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, '{}', 'utf8');
    return JSON.parse(fs.readFileSync(filePath, 'utf8') || '{}');
  } catch {
    return {};
  }
}

function writeJson(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[JSON Store Error]:', err);
  }
}

function isStaffInteractionMember(member, guild, user) {
  if (!user) return false;
  if (user.id === FOUNDER_USER_ID || (user.username || '').toLowerCase() === FOUNDER_USERNAME) {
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

let safeReplyFn = null;
try {
  ({ safeReply: safeReplyFn } = require('../utils/safeInteraction'));
} catch {
  safeReplyFn = null;
}

async function safeReply(interaction, payload) {
  if (typeof safeReplyFn === 'function') {
    return safeReplyFn(interaction, payload);
  }
  if (!interaction) return null;
  const options = typeof payload === 'string' ? { content: payload } : payload;
  if (interaction.deferred || interaction.replied) {
    return interaction.followUp(options).catch(() => null);
  }
  return interaction.reply(options).catch(() => null);
}

async function safeDefer(interaction, options = {}) {
  if (!interaction || interaction.deferred || interaction.replied) return;
  await interaction.deferReply(options).catch((err) => {
    if (err?.code !== 40060 && err?.code !== 10062) {
      console.warn('[Defer Warning]:', err?.message || err);
    }
  });
}

async function safeEditOrReply(interaction, payload) {
  if (!interaction) return null;
  const options = typeof payload === 'string' ? { content: payload } : payload;
  if (interaction.deferred && !interaction.replied) {
    return interaction.editReply(options).catch(() => null);
  }
  if (interaction.replied) {
    return interaction.followUp(options).catch(() => null);
  }
  return interaction.reply(options).catch(() => null);
}

async function isAdminInteraction(interaction) {
  if (!interaction?.guild || !interaction?.user) return false;
  if (interaction.guild.ownerId === interaction.user.id) return true;
  if (
    interaction.user.id === FOUNDER_USER_ID ||
    (interaction.user.username || '').toLowerCase() === FOUNDER_USERNAME
  ) {
    return true;
  }
  const member =
    interaction.member && typeof interaction.member.permissions !== 'undefined'
      ? interaction.member
      : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  return Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator));
}

function buildBusyLockEmbed(activeClient, botBusy) {
  const line = activeClient?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';
  return new EmbedBuilder()
    .setColor(activeClient?.bwTheme?.danger || '#E74C3C')
    .setTitle('⛔ Bot Currently Busy (Do Not Disturb)')
    .setDescription(
      `${line}\n**GxY Hosting || Utility** is temporarily locked for maintenance.\nOnly **Administrators** can run commands right now.\n${line}`
    )
    .addFields({
      name: '📝 Reason',
      value: `> ${botBusy.reason || 'Maintenance in progress.'}`
    })
    .setFooter({ text: activeClient?.brand?.footer || 'Powered By GxY Hosting' })
    .setTimestamp();
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    const activeClient = client || interaction?.client;
    try {
      if (!interaction) return;

      const botBusy = getBotBusyState();
      const isCommandOrComponent =
        interaction.isChatInputCommand() ||
        interaction.isButton() ||
        interaction.isAnySelectMenu() ||
        interaction.isModalSubmit();

      if (botBusy.busy && isCommandOrComponent) {
        const isAdmin = await isAdminInteraction(interaction);
        if (!isAdmin) {
          await safeReply(interaction, {
            embeds: [buildBusyLockEmbed(activeClient, botBusy)],
            flags: MessageFlags.Ephemeral
          });
          return;
        }
      }

      if (interaction.isChatInputCommand()) {
        const command = activeClient?.commands?.get(interaction.commandName);
        if (!command || typeof command.execute !== 'function') {
          await safeReply(interaction, {
            content: '⚠️ This command is not available right now.',
            flags: MessageFlags.Ephemeral
          });
          return;
        }
        await command.execute(interaction, activeClient);
        return;
      }

      if (interaction.isAutocomplete()) {
        const command = activeClient?.commands?.get(interaction.commandName);
        if (command && typeof command.autocomplete === 'function') {
          await command.autocomplete(interaction, activeClient);
        }
        return;
      }

      const customId = interaction.customId || '';
      if (
        interaction.isButton() ||
        interaction.isAnySelectMenu() ||
        interaction.isModalSubmit()
      ) {
        // 1. Handle Ticket Open Buttons (Main Panel)
        if (interaction.isButton() && TICKET_TYPES[customId]) {
          const lockKey = `${interaction.guildId || 'dm'}:${interaction.user.id}:${customId}`;
          if (processingTicketOpen.has(lockKey)) {
            return;
          }
          processingTicketOpen.add(lockKey);

          try {
            await safeDefer(interaction, { flags: MessageFlags.Ephemeral });

            const guild = interaction.guild;
            if (!guild) {
              await safeEditOrReply(interaction, '❌ Tickets can only be opened inside a server.');
              return;
            }

            const ticketConfig = TICKET_TYPES[customId];
            const cleanUser =
              interaction.user.username
                .toLowerCase()
                .replace(/[^a-z0-9-]/g, '')
                .slice(0, 12) || 'user';
            const channelName = `${ticketConfig.prefix}-${cleanUser}`;

            const existing = guild.channels.cache.find(
              (ch) =>
                ch.type === ChannelType.GuildText &&
                (ch.name === channelName || ch.topic?.includes(`(${interaction.user.id})`))
            );

            if (existing) {
              await safeEditOrReply(interaction, `ℹ️ You already have an open ticket: ${existing}`);
              return;
            }

            const overwrites = [
              {
                id: guild.roles.everyone.id,
                deny: [PermissionFlagsBits.ViewChannel]
              },
              {
                id: interaction.user.id,
                allow: [
                  PermissionFlagsBits.ViewChannel,
                  PermissionFlagsBits.SendMessages,
                  PermissionFlagsBits.ReadMessageHistory,
                  PermissionFlagsBits.AttachFiles
                ]
              },
              {
                id: activeClient.user.id,
                allow: [
                  PermissionFlagsBits.ViewChannel,
                  PermissionFlagsBits.SendMessages,
                  PermissionFlagsBits.ManageChannels,
                  PermissionFlagsBits.ReadMessageHistory
                ]
              }
            ];

            for (const roleId of ALL_STAFF_ROLE_IDS) {
              if (guild.roles.cache.has(roleId)) {
                overwrites.push({
                  id: roleId,
                  allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.AttachFiles
                  ]
                });
              }
            }

            const ticketChannel = await guild.channels.create({
              name: channelName,
              type: ChannelType.GuildText,
              topic: `Ticket (${ticketConfig.label}) opened by ${interaction.user.tag} (${interaction.user.id})`,
              permissionOverwrites: overwrites
            });

            const activeTickets = readJson(ACTIVE_TICKETS_FILE);
            activeTickets[ticketChannel.id] = {
              channelId: ticketChannel.id,
              guildId: guild.id,
              ownerId: interaction.user.id,
              type: ticketConfig.label,
              openedAt: Date.now()
            };
            writeJson(ACTIVE_TICKETS_FILE, activeTickets);

            const line = activeClient?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';
            const welcomeEmbed = new EmbedBuilder()
              .setColor('#0B0B0E')
              .setTitle(`${ticketConfig.emoji} ${ticketConfig.label} — GxY Hosting`)
              .setDescription(
                `${line}\nWelcome ${interaction.user}! Our staff team has been notified.\n\n• **Do not ping/tag** staff roles or staff members directly in chat.\n• Need staff attention? Use **Ping Staff** (available every **3 hours**).\n• Staff can click **Claim Ticket** (or type \`,claim\`) to claim, or **Close Ticket** when finished.\n${line}`
              )
              .setFooter({ text: activeClient?.brand?.footer || 'Powered By GxY Hosting' })
              .setTimestamp();

            const ticketControls = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId('ticket_claim_panel')
                .setLabel('Claim Ticket')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🛡️'),
              new ButtonBuilder()
                .setCustomId('ticket_ping_staff')
                .setLabel('Ping Staff')
                .setStyle(ButtonStyle.Primary)
                .setEmoji('📣'),
              new ButtonBuilder()
                .setCustomId('ticket_close_panel')
                .setLabel('Close Ticket')
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🔒')
            );

            await ticketChannel.send({
              content: `${interaction.user}`,
              embeds: [welcomeEmbed],
              components: [ticketControls]
            });

            await safeEditOrReply(interaction, `✅ Ticket created: ${ticketChannel}`);
          } finally {
            processingTicketOpen.delete(lockKey);
          }
          return;
        }

        // 2. Handle Ping Staff Button inside Opened Ticket (3-hour cooldown)
        if (interaction.isButton() && customId === 'ticket_ping_staff') {
          const ch = interaction.channel;
          const activeTickets = readJson(ACTIVE_TICKETS_FILE);
          const prefixes = ['order-', 'tech-', 'support-', 'warranty-', 'sub-', 'ticket-'];
          const isTicket =
            Boolean(activeTickets[ch?.id]) ||
            prefixes.some((p) => ch?.name?.toLowerCase().startsWith(p)) ||
            Boolean(ch?.topic?.toLowerCase().includes('ticket'));

          if (!isTicket) {
            await safeReply(interaction, {
              content: '❌ This button only works inside active ticket channels.',
              flags: MessageFlags.Ephemeral
            });
            return;
          }

          const cdStore = readJson(PING_STAFF_COOLDOWN_FILE);
          const cdKey = `${interaction.guild.id}:${ch.id}`;
          const lastPingedAt = cdStore[cdKey] || 0;
          const now = Date.now();
          const remainingMs = PING_COOLDOWN_MS - (now - lastPingedAt);

          if (remainingMs > 0) {
            const unlockUnix = Math.floor((lastPingedAt + PING_COOLDOWN_MS) / 1000);
            await safeReply(interaction, {
              content: `⏳ **Ping Staff** is on a **3-hour** cooldown for this ticket. You can ping staff again <t:${unlockUnix}:R> (<t:${unlockUnix}:t>).`,
              flags: MessageFlags.Ephemeral
            });
            return;
          }

          cdStore[cdKey] = now;
          writeJson(PING_STAFF_COOLDOWN_FILE, cdStore);

          const rolePings = ALL_STAFF_ROLE_IDS.filter((id) =>
            interaction.guild.roles.cache.has(id)
          )
            .map((id) => `<@&${id}>`)
            .join(' ');

          const line = activeClient?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';
          const pingEmbed = new EmbedBuilder()
            .setColor('#0B0B0E')
            .setTitle('📣 Staff Alert — Ticket Assistance Requested')
            .setDescription(
              `${line}\n${interaction.user} requested staff attention in ${ch}.\nNext **Ping Staff** cooldown resets in **3 hours**.\n${line}`
            )
            .setFooter({ text: activeClient?.brand?.footer || 'Powered By GxY Hosting' })
            .setTimestamp();

          await safeReply(interaction, {
            content: rolePings || '📣 Staff alerted!',
            embeds: [pingEmbed]
          });
          return;
        }

        // 3. Handle Claim Ticket Button (ticket_claim_panel)
        if (interaction.isButton() && customId === 'ticket_claim_panel') {
          const ch = interaction.channel;
          const guild = interaction.guild;
          const member =
            interaction.member && typeof interaction.member.roles !== 'undefined'
              ? interaction.member
              : await guild.members.fetch(interaction.user.id).catch(() => null);

          if (!isStaffInteractionMember(member, guild, interaction.user)) {
            await safeReply(interaction, {
              content: '❌ Only **Staff Members** can claim tickets.',
              flags: MessageFlags.Ephemeral
            });
            return;
          }

          const activeTickets = readJson(ACTIVE_TICKETS_FILE);
          const prefixes = ['order-', 'tech-', 'support-', 'warranty-', 'sub-', 'ticket-'];
          const isTicket =
            Boolean(activeTickets[ch?.id]) ||
            prefixes.some((p) => ch?.name?.toLowerCase().startsWith(p)) ||
            Boolean(ch?.topic?.toLowerCase().includes('ticket'));

          if (!isTicket) {
            await safeReply(interaction, {
              content: '❌ This button only works inside active ticket channels.',
              flags: MessageFlags.Ephemeral
            });
            return;
          }

          const ticketInfo = activeTickets[ch.id] || {
            channelId: ch.id,
            guildId: guild.id,
            openedAt: ch.createdTimestamp || Date.now()
          };

          if (ticketInfo.claimedBy && ticketInfo.claimedBy !== interaction.user.id) {
            await safeReply(interaction, {
              content: `❌ This ticket is already claimed by <@${ticketInfo.claimedBy}>.`,
              flags: MessageFlags.Ephemeral
            });
            return;
          }

          await safeDefer(interaction);

          const isNewClaim = ticketInfo.claimedBy !== interaction.user.id;
          ticketInfo.claimedBy = interaction.user.id;
          ticketInfo.claimedAt = ticketInfo.claimedAt || Date.now();
          activeTickets[ch.id] = ticketInfo;
          writeJson(ACTIVE_TICKETS_FILE, activeTickets);

          const statsStore = readJson(STAFF_STATS_FILE);
          const key = `${guild.id}:${interaction.user.id}`;
          if (!statsStore[key]) {
            statsStore[key] = {
              claimed: 0,
              closed: 0,
              xp: 0,
              ratingSum: 0,
              ratingCount: 0,
              staffSince: member?.joinedTimestamp || Date.now()
            };
          }
          if (isNewClaim) {
            statsStore[key].claimed += 1;
            statsStore[key].xp += 150;
          }
          writeJson(STAFF_STATS_FILE, statsStore);

          const staffData = statsStore[key];
          const tenureDays = Math.max(
            1,
            Math.floor((Date.now() - (staffData.staffSince || Date.now())) / (24 * 60 * 60 * 1000))
          );
          const rating =
            staffData.ratingCount > 0
              ? `${(staffData.ratingSum / staffData.ratingCount).toFixed(1)}★`
              : 'N/A';

          const isAdmin = Boolean(
            guild.ownerId === interaction.user.id ||
              member?.permissions?.has(PermissionFlagsBits.Administrator)
          );

          const cardAttachment = await generateStaffClaimCard({
            user: interaction.user,
            member,
            claimed: staffData.claimed,
            closed: staffData.closed,
            rating,
            tenureDays,
            xp: staffData.xp,
            isAdmin
          });

          if (interaction.message?.editable) {
            const updatedRow = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId('ticket_claim_panel')
                .setLabel(`Claimed by ${interaction.user.username}`)
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('✅')
                .setDisabled(true),
              new ButtonBuilder()
                .setCustomId('ticket_ping_staff')
                .setLabel('Ping Staff')
                .setStyle(ButtonStyle.Primary)
                .setEmoji('📣'),
              new ButtonBuilder()
                .setCustomId('ticket_close_panel')
                .setLabel('Close Ticket')
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🔒')
            );
            await interaction.message.edit({ components: [updatedRow] }).catch(() => {});
          }

          const line = activeClient?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';
          const claimEmbed = new EmbedBuilder()
            .setColor('#0B0B0E')
            .setTitle('🎫 Ticket Claimed — GxY Hosting')
            .setDescription(
              `${line}\nYour ticket is now being handled by ${interaction.user}.\nPlease explain everything clearly so we can assist you right away!\n${line}`
            )
            .setImage('attachment://gxy-staff-claim.png')
            .setFooter({ text: activeClient?.brand?.footer || 'Powered By GxY Hosting' })
            .setTimestamp();

          await safeEditOrReply(interaction, {
            content: `${interaction.user}`,
            embeds: [claimEmbed],
            files: [cardAttachment]
          });
          return;
        }

        // 4. Handle Close Ticket Button (ticket_close_panel)
        if (interaction.isButton() && customId === 'ticket_close_panel') {
          const ch = interaction.channel;
          const activeTickets = readJson(ACTIVE_TICKETS_FILE);
          const prefixes = ['order-', 'tech-', 'support-', 'warranty-', 'sub-', 'ticket-'];
          const isTicket =
            Boolean(activeTickets[ch?.id]) ||
            prefixes.some((p) => ch?.name?.toLowerCase().startsWith(p)) ||
            Boolean(ch?.topic?.toLowerCase().includes('ticket'));

          if (!isTicket) {
            await safeReply(interaction, {
              content: '❌ This button only closes active ticket channels.',
              flags: MessageFlags.Ephemeral
            });
            return;
          }

          await safeDefer(interaction);

          const ticketInfo = activeTickets[ch.id] || {};
          const closerId = ticketInfo.claimedBy || interaction.user.id;
          const closeReason = 'Ticket closed via panel.';

          const statsStore = readJson(STAFF_STATS_FILE);
          const key = `${interaction.guild.id}:${closerId}`;
          if (!statsStore[key]) {
            statsStore[key] = {
              claimed: 0,
              closed: 0,
              xp: 0,
              ratingSum: 0,
              ratingCount: 0,
              staffSince: Date.now()
            };
          }
          statsStore[key].closed += 1;
          statsStore[key].xp += 100;
          writeJson(STAFF_STATS_FILE, statsStore);

          delete activeTickets[ch.id];
          writeJson(ACTIVE_TICKETS_FILE, activeTickets);

          await handleTicketCloseDelivery({
            client: activeClient,
            channel: ch,
            ticketInfo,
            closedById: interaction.user.id,
            closeReason
          });

          const line = activeClient?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';
          const closeEmbed = new EmbedBuilder()
            .setColor('#0B0B0E')
            .setTitle('🔒 Ticket Closing — GxY Hosting')
            .setDescription(
              `${line}\nThis ticket was closed by <@${interaction.user.id}>.\nChannel will be deleted in **5 seconds**.\n${line}`
            )
            .addFields({ name: '🛡️ Handled By', value: `<@${closerId}>`, inline: true })
            .setFooter({ text: activeClient?.brand?.footer || 'Powered By GxY Hosting' })
            .setTimestamp();

          await safeEditOrReply(interaction, { embeds: [closeEmbed] });

          setTimeout(() => {
            ch.delete(`Ticket closed via button by ${interaction.user.tag}`).catch(() => {});
          }, 5000);
          return;
        }

        if (customId.startsWith('config_')) {
          const configCmd = client.commands?.get('config');
          if (configCmd && typeof configCmd.handleComponent === 'function') {
            await configCmd.handleComponent(interaction, client);
            return;
          }
        }

        if (typeof client.handleComponentInteraction === 'function') {
          await client.handleComponentInteraction(interaction, client);
          return;
        }

        const handler =
          client.buttons?.get(customId) ||
          client.selectMenus?.get(customId) ||
          client.modals?.get(customId);

        if (handler && typeof handler.execute === 'function') {
          await handler.execute(interaction, client);
          return;
        }

        await safeReply(interaction, {
          content: '⚠️ This button or menu is no longer active.',
          flags: MessageFlags.Ephemeral
        });
      }
    } catch (err) {
      if (err?.code === 10062 || err?.code === 40060) {
        console.warn('[InteractionCreate Warning]: Interaction expired or already acknowledged (' + err.code + ')');
        return;
      }
      console.error('[InteractionCreate Error]:', err);
      await safeReply(interaction, {
        content: '❌ Error: ' + (err.message || 'Something went wrong while running that interaction.'),
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
    }
  }
};