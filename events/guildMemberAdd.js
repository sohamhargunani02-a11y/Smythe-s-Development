const path = require('path');
const fs = require('fs');
const { Events, EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { getGuildConfig } = require('../utils/channelConfig');

const AUTO_ROLE_ID = process.env.AUTO_ROLE_ID || '1580945528353591438';
const WELCOME_IMG = path.join(__dirname, '..', 'assets', 'welcome2.jpg');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member, client) {
    const guild = member.guild;

    // 1. Auto-role
    try {
      const role = guild.roles.cache.get(AUTO_ROLE_ID);
      if (role) await member.roles.add(role);
    } catch (err) {
      console.error('[Auto-Role Error]:', err.message);
    }

    const cfg = getGuildConfig(guild.id);

    // 2. Detect who invited the member
    let inviterUser = null;
    let totalInvites = 0;

    try {
      const oldInvites = client.inviteCache?.get(guild.id);
      const newInvites = await guild.invites.fetch();
      client.inviteCache?.set(guild.id, newInvites);

      if (oldInvites) {
        const usedInvite = newInvites.find((inv) => {
          const prev = oldInvites.get(inv.code);
          return prev && (inv.uses || 0) > (prev.uses || 0);
        });

        if (usedInvite?.inviter) {
          inviterUser = usedInvite.inviter;
          // Sum all invite uses by this inviter across the server
          newInvites.forEach((inv) => {
            if (inv.inviter?.id === inviterUser.id) {
              totalInvites += inv.uses || 0;
            }
          });
        }
      }
    } catch (err) {
      console.error('[Invite Track Error]:', err.message);
    }

    // 3. Send Welcome Embed + welcome2.jpg
    if (cfg.welcomeChannelId) {
      const welcomeChannel = guild.channels.cache.get(cfg.welcomeChannelId);
      if (welcomeChannel?.isTextBased()) {
        const files = [];
        const embed = new EmbedBuilder()
          .setColor('#4FD1C5')
          .setTitle(`🎉 Welcome to ${guild.name}!`)
          .setDescription(
            [
              `Hey ${member}, we're genuinely hyped to have you here! ✨`,
              `Make yourself at home, explore the server, and don't hesitate to open a ticket if you need anything.`,
              '',
              `**Member #${guild.memberCount}** • Joined <t:${Math.floor(Date.now() / 1000)}:R>`
            ].join('\n')
          )
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: '👤 User', value: `${member.user.tag}`, inline: true },
            {
              name: '📅 Account Created',
              value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`,
              inline: true
            },
            {
              name: '🎟️ Invited By',
              value: inviterUser ? `${inviterUser} (**${totalInvites}** invites)` : 'Direct / Unknown',
              inline: true
            }
          )
          .setFooter({ text: 'Powered By GxY Hosting' })
          .setTimestamp();

        if (fs.existsSync(WELCOME_IMG)) {
          files.push(new AttachmentBuilder(WELCOME_IMG, { name: 'welcome2.jpg' }));
          embed.setImage('attachment://welcome2.jpg');
        }

        try {
          await welcomeChannel.send({ content: `Welcome ${member}!`, embeds: [embed], files });
        } catch (err) {
          console.error('[Welcome Send Error]:', err.message);
        }
      }
    }

    // 4. Send Invites Channel Log
    if (cfg.invitesChannelId) {
      const invitesChannel = guild.channels.cache.get(cfg.invitesChannelId);
      if (invitesChannel?.isTextBased()) {
        const inviteEmbed = new EmbedBuilder()
          .setColor('#6366F1')
          .setAuthor({
            name: 'Invite Tracker',
            iconURL: member.user.displayAvatarURL({ size: 128 })
          })
          .setDescription(
            inviterUser
              ? `📨 ${member} has been invited by ${inviterUser}!\n` +
                `🏆 ${inviterUser} now has **${totalInvites}** ${totalInvites === 1 ? 'invite' : 'invites'}!`
              : `📨 ${member} just joined the server!\n` +
                `❔ Couldn't confirm who invited them (direct link or vanity URL).`
          )
          .setFooter({ text: `Member #${guild.memberCount} • Powered By GxY Hosting` })
          .setTimestamp();

        try {
          await invitesChannel.send({ embeds: [inviteEmbed] });
        } catch (err) {
          console.error('[Invite Log Send Error]:', err.message);
        }
      }
    }
  }
};