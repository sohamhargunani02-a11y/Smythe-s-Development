const path = require('path');
const fs = require('fs');
const { Events, EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { getGuildConfig } = require('../utils/channelConfig');

const GOODBYE_IMG = path.join(__dirname, '..', 'assets', 'goodbye.jpg');

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member) {
    const guild = member.guild;
    const cfg = getGuildConfig(guild.id);
    if (!cfg.leaveChannelId) return;

    const leaveChannel = guild.channels.cache.get(cfg.leaveChannelId);
    if (!leaveChannel?.isTextBased()) return;

    const files = [];
    const joinedText = member.joinedTimestamp
      ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`
      : 'Unknown';

    const embed = new EmbedBuilder()
      .setColor('#FF6B6B')
      .setTitle(`👋 Goodbye, ${member.user.username}!`)
      .setDescription(
        [
          `**${member.user.tag}** has left **${guild.name}**.`,
          `We're sad to see you go—thanks for being part of our community! The door is always open if you ever decide to come back. 💙`
        ].join('\n')
      )
      .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: '🕒 Joined Server', value: joinedText, inline: true },
        { name: '👥 Members Left', value: `**${guild.memberCount}**`, inline: true }
      )
      .setFooter({ text: 'Powered By GxY Hosting' })
      .setTimestamp();

    if (fs.existsSync(GOODBYE_IMG)) {
      files.push(new AttachmentBuilder(GOODBYE_IMG, { name: 'goodbye.jpg' }));
      embed.setImage('attachment://goodbye.jpg');
    }

    try {
      await leaveChannel.send({ embeds: [embed], files });
    } catch (err) {
      console.error('[Leave Send Error]:', err.message);
    }
  }
};