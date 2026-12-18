const {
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
      ].join('\n'),
      [
        {
          name: '🤖 Custom Discord Bots',
          value: [
            '• **Starter** — Tickets, moderation, welcome & custom commands',
            '• **Studio** — MongoDB persistence, economy, leveling, music & UI',
            '• **Warranty** — Full setup + **4-Month Bug-Fix Warranty**'
          ].join('\n'),
          inline: false
        },
        {
          name: '⚡ 24/7 Bot Hosting',
          value: '• Node.js & Python\n• Auto-restart & uptime\n• MongoDB ready',
          inline: true
        },
        {
          name: '🌐 Website Hosting',
          value: '• Custom domain & SSL\n• Fast global delivery\n• Portfolios & stores',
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
        ? `⚠️ You already have an active order ticket: ${channel}`
        : `✅ Order ticket created: ${channel}`
    });
  }
};
