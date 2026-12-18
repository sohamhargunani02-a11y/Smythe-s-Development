const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  MessageFlags
} = require('discord.js');
const { GuildConfig } = require('../../utils/models');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('View or override GxY Hosting || Utility channels, roles & prefix')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('prefix').setDescription('Server command prefix (default: ,)'))
    .addChannelOption((o) =>
      o
        .setName('welcome')
        .setDescription('Channel for new member welcome embeds')
        .addChannelTypes(ChannelType.GuildText)
    )
    .addRoleOption((o) => o.setName('staff_role').setDescription('Override staff role'))
    .addChannelOption((o) =>
      o
        .setName('orders_category')
        .setDescription('Override Orders category')
        .addChannelTypes(ChannelType.GuildCategory)
    )
    .addChannelOption((o) =>
      o
        .setName('support_category')
        .setDescription('Override Support category')
        .addChannelTypes(ChannelType.GuildCategory)
    )
    .addChannelOption((o) =>
      o
        .setName('transcripts')
        .setDescription('Override closed ticket transcripts channel')
        .addChannelTypes(ChannelType.GuildText)
    )
    .addChannelOption((o) =>
      o
        .setName('vouches')
        .setDescription('Override client reviews/vouches channel')
        .addChannelTypes(ChannelType.GuildText)
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const update = {};
    const prefixOpt = interaction.options.getString('prefix');
    const welcome = interaction.options.getChannel('welcome');
    const staffRole = interaction.options.getRole('staff_role');
    const ordersCat = interaction.options.getChannel('orders_category');
    const supportCat = interaction.options.getChannel('support_category');
    const transcripts = interaction.options.getChannel('transcripts');
    const vouches = interaction.options.getChannel('vouches');

    if (prefixOpt) update.prefix = prefixOpt.trim().slice(0, 5);
    if (welcome) update.welcomeChannelId = welcome.id;
    if (staffRole) update.staffRoleId = staffRole.id;
    if (ordersCat) update.ordersCategoryId = ordersCat.id;
    if (supportCat) update.supportCategoryId = supportCat.id;
    if (transcripts) update.transcriptChannelId = transcripts.id;
    if (vouches) update.vouchChannelId = vouches.id;

    const cfg = await GuildConfig.findOneAndUpdate(
      { guildId: interaction.guild.id },
      { $set: update },
      { upsert: true, new: true }
    ).lean();

    const env = client.envConfig;
    const effPrefix = cfg.prefix || client.defaultPrefix || ',';
    const effStaff = cfg.staffRoleId || env.staffRoleId;
    const effOrders = cfg.ordersCategoryId || env.catOrdersId;
    const effSupport = cfg.supportCategoryId || env.catSupportId;
    const effTranscripts = cfg.transcriptChannelId || env.transcriptsChannelId;
    const effVouches = cfg.vouchChannelId || env.reviewsChannelId;
    const effLogs = cfg.logsChannelId || env.logsChannelId;

    const embed = new EmbedBuilder()
      .setColor(client.brand.accent)
      .setTitle('⚙️ GxY Hosting || Utility — Active Configuration')
      .addFields(
        { name: 'Base Prefix', value: `\`${effPrefix}\``, inline: true },
        { name: 'Staff Role', value: effStaff ? `<@&${effStaff}>` : '\`Not set\`', inline: true },
        { name: 'Orders Category', value: effOrders ? `<#${effOrders}>` : '\`Not set\`', inline: true },
        { name: 'Support Category', value: effSupport ? `<#${effSupport}>` : '\`Not set\`', inline: true },
        { name: 'Transcripts', value: effTranscripts ? `<#${effTranscripts}>` : '\`Not set\`', inline: true },
        { name: 'Reviews / Vouches', value: effVouches ? `<#${effVouches}>` : '\`Not set\`', inline: true },
        { name: 'Logs Channel', value: effLogs ? `<#${effLogs}>` : '\`Not set\`', inline: true },
        { name: 'Welcome Channel', value: cfg.welcomeChannelId ? `<#${cfg.welcomeChannelId}>` : '\`Not set\`', inline: true },
        { name: 'Active Warranty Role', value: env.activeWarrantyRoleId ? `<@&${env.activeWarrantyRoleId}>` : '\`Not set\`', inline: true }
      )
      .setFooter({ text: client.brand.footer })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }
};
