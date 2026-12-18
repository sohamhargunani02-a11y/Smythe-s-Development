const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags
} = require('discord.js');
const mongoose = require('mongoose');

function getVouchModel() {
  if (mongoose.models.Vouch) return mongoose.models.Vouch;
  const vouchSchema = new mongoose.Schema({
    guildId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    userTag: { type: String, default: '' },
    service: { type: String, default: 'Hosting Service' },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    review: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
  });
  return mongoose.model('Vouch', vouchSchema);
}

function buildLightEmbed(client, title, description, fields = []) {
  if (typeof client?.bwLightEmbed === 'function') {
    return client.bwLightEmbed(title, description, fields);
  }
  if (typeof client?.bwEmbed === 'function') {
    return client.bwEmbed(title, description, fields, client?.bwTheme?.white || '#F8F9FA');
  }
  const embed = new EmbedBuilder()
    .setColor('#F8F9FA')
    .setFooter({ text: client?.brand?.footer || 'Powered By GxY Hosting' })
    .setTimestamp();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  return embed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('vouch')
    .setDescription('Submit a verified client review & vouch for GxY Hosting')
    .addIntegerOption((opt) =>
      opt
        .setName('rating')
        .setDescription('Rating from 1 to 5 stars')
        .setMinValue(1)
        .setMaxValue(5)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('service')
        .setDescription('Service purchased (e.g. Discord Bot Hosting, Website Hosting)')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('review')
        .setDescription('Your honest feedback about our service')
        .setRequired(true)
    ),

  async execute(interaction, client) {
    const activeClient = client || interaction.client;
    if (!interaction?.guild) {
      return interaction.reply({ content: '❌ Server-only command.', flags: MessageFlags.Ephemeral }).catch(() => {});
    }

    const rating = Math.min(5, Math.max(1, interaction.options.getInteger('rating', true)));
    const service = interaction.options.getString('service', true).trim().slice(0, 100);
    const review = interaction.options.getString('review', true).trim().slice(0, 900);
    const stars = '⭐'.repeat(rating) + '☆'.repeat(5 - rating);
    const line = activeClient?.brand?.line || '━━━━━━━━━━━━━━━━━━━━';

    const Vouch = getVouchModel();
    let vouchNumber = 1;

    try {
      await Vouch.create({
        guildId: interaction.guild.id,
        userId: interaction.user.id,
        userTag: interaction.user.tag || interaction.user.username,
        service,
        rating,
        review
      });
      vouchNumber = await Vouch.countDocuments({ guildId: interaction.guild.id });
    } catch (err) {
      console.error('[Vouch DB Save Warning]:', err.message);
    }

    // Resolve target vouch/reviews channel
    let targetChannelId = activeClient?.envConfig?.reviewsChannelId || null;
    if (activeClient?.models?.GuildConfig) {
      const cfg = await activeClient.models.GuildConfig
        .findOne({ guildId: interaction.guild.id })
        .lean()
        .catch(() => null);
      if (cfg?.vouchChannelId) targetChannelId = cfg.vouchChannelId;
    }

    const targetChannel =
      (targetChannelId &&
        (interaction.guild.channels.cache.get(targetChannelId) ||
          (await interaction.guild.channels.fetch(targetChannelId).catch(() => null)))) ||
      interaction.channel;

    const vouchEmbed = buildLightEmbed(
      activeClient,
      `💖 New Client Vouch  —  #${vouchNumber}`,
      `${line}\n${stars}  (**${rating}/5**)\n${line}`,
      [
        { name: '👤 Client', value: `<@${interaction.user.id}> (\`${interaction.user.tag || interaction.user.username}\`)`, inline: true },
        { name: '🛠️ Service', value: `\`${service}\``, inline: true },
        { name: '📝 Review', value: `> ${review}`, inline: false }
      ]
    ).setThumbnail(interaction.user.displayAvatarURL({ size: 128 }));

    if (targetChannel && typeof targetChannel.send === 'function') {
      await targetChannel.send({ embeds: [vouchEmbed] });
    }

    if (typeof activeClient?.sendLog === 'function') {
      await activeClient.sendLog(
        interaction.guild,
        `💖 Vouch #${vouchNumber} Submitted`,
        `**Client:** <@${interaction.user.id}>\n**Service:** ${service}\n**Rating:** ${rating}/5\n**Review:** ${review}`,
        activeClient?.bwTheme?.accent
      );
    }

    const confirmText =
      targetChannel && targetChannel.id !== interaction.channel.id
        ? `✅ Thank you for your vouch! Posted in ${targetChannel}.`
        : '✅ Thank you for your vouch!';

    return interaction.reply({
      content: confirmText,
      flags: MessageFlags.Ephemeral
    }).catch(() => {});
  }
};