const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { Warranty } = require('../../utils/models');

function buildPassEmbed(record, client, titleOverride) {
  const now = Date.now();
  const active = record.expiresAt > now;
  const daysLeft = Math.max(0, Math.ceil((record.expiresAt - now) / 86400000));
  const expUnix = Math.floor(record.expiresAt / 1000);

  return client.embed({
    variant: active ? 'light' : 'dark',
    author: { name: '🛡️ WARRANTY PASS  •  GxY Hosting || Utility' },
    title:
      titleOverride ||
      (active ? `✅ Active Warranty  —  ${record.orderId}` : `⌛ Expired Warranty  —  ${record.orderId}`),
    description: `${client.brand.line}\nOfficial coverage record for **GxY Hosting || Utility**.\n${client.brand.line}`,
    fields: [
      { name: '🔑 Order ID', value: `\`${record.orderId}\``, inline: true },
      { name: '👤 Client', value: `<@${record.userId}>`, inline: true },
      {
        name: '📌 Status',
        value: active ? `🟢 \`ACTIVE\`  •  ${daysLeft}d left` : '🔴 `EXPIRED`',
        inline: true
      },
      { name: '🛠️ Service', value: `\`${record.service}\``, inline: false },
      { name: '📅 Valid Until', value: `<t:${expUnix}:F>  (<t:${expUnix}:R>)`, inline: false }
    ]
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warranty')
    .setDescription('Issue, extend, or check GxY Hosting client warranties')
    .addSubcommand((sub) =>
      sub
        .setName('check')
        .setDescription('Check remaining warranty time by Order ID')
        .addStringOption((o) => o.setName('id').setDescription('Warranty / Order ID').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('issue')
        .setDescription('[Owner] Issue a new client warranty pass & roles')
        .addStringOption((o) => o.setName('id').setDescription('Unique Order ID').setRequired(true))
        .addUserOption((o) => o.setName('client').setDescription('Client user').setRequired(true))
        .addIntegerOption((o) => o.setName('days').setDescription('Coverage in days').setRequired(true).setMinValue(1))
        .addStringOption((o) => o.setName('service').setDescription('Service name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('extend')
        .setDescription('[Owner] Add bonus warranty days to an Order ID')
        .addStringOption((o) => o.setName('id').setDescription('Warranty / Order ID').setRequired(true))
        .addIntegerOption((o) => o.setName('days').setDescription('Extra days').setRequired(true).setMinValue(1))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const ownerIds = client.envConfig?.ownerIds || [];

    if ((sub === 'issue' || sub === 'extend') && ownerIds.length > 0 && !ownerIds.includes(interaction.user.id)) {
      return interaction.reply({
        content: '🔒 Only **GxY Hosting** owners can issue or extend warranties.',
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply();

    if (sub === 'check') {
      const id = interaction.options.getString('id', true).trim();
      const record = await Warranty.findOne({ key: id.toLowerCase() }).lean();
      if (!record) {
        return interaction.editReply({ content: `🔍 No warranty found for ID \`${id}\`.` });
      }
      return interaction.editReply({ embeds: [buildPassEmbed(record, client)] });
    }

    if (sub === 'issue') {
      const orderId = interaction.options.getString('id', true).trim();
      const targetUser = interaction.options.getUser('client', true);
      const days = interaction.options.getInteger('days', true);
      const service = interaction.options.getString('service', true);
      const now = Date.now();

      const record = await Warranty.findOneAndUpdate(
        { key: orderId.toLowerCase() },
        {
          orderId,
          key: orderId.toLowerCase(),
          userId: targetUser.id,
          service,
          startedAt: now,
          expiresAt: now + days * 86400000
        },
        { upsert: true, new: true }
      ).lean();

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (member) {
        if (client.envConfig.verifiedClientRoleId) {
          await member.roles.add(client.envConfig.verifiedClientRoleId).catch(() => {});
        }
        if (client.envConfig.activeWarrantyRoleId) {
          await member.roles.add(client.envConfig.activeWarrantyRoleId).catch(() => {});
        }
      }

      await client.sendLog(
        interaction.guild,
        '🛡️ Warranty Issued',
        `**Order ID:** \`${orderId}\`\n**Client:** <@${targetUser.id}>\n**Service:** \`${service}\`\n**Duration:** \`${days}d\``,
        client.bwTheme.white
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(record, client, `✅ Warranty Issued  —  ${record.orderId}`)]
      });
    }

    if (sub === 'extend') {
      const id = interaction.options.getString('id', true).trim();
      const extraDays = interaction.options.getInteger('days', true);
      const existing = await Warranty.findOne({ key: id.toLowerCase() }).lean();
      if (!existing) {
        return interaction.editReply({ content: `🔍 No warranty found for ID \`${id}\`.` });
      }

      const base = existing.expiresAt > Date.now() ? existing.expiresAt : Date.now();
      const updated = await Warranty.findOneAndUpdate(
        { key: id.toLowerCase() },
        { expiresAt: base + extraDays * 86400000 },
        { new: true }
      ).lean();

      const member = await interaction.guild.members.fetch(existing.userId).catch(() => null);
      if (member && client.envConfig.activeWarrantyRoleId) {
        await member.roles.add(client.envConfig.activeWarrantyRoleId).catch(() => {});
      }

      await client.sendLog(
        interaction.guild,
        '➕ Warranty Extended',
        `**Order ID:** \`${existing.orderId}\`\n**Added:** \`+${extraDays}d\`\n**By:** <@${interaction.user.id}>`,
        client.bwTheme.silver
      );

      return interaction.editReply({
        embeds: [buildPassEmbed(updated, client, `➕ Warranty Extended (+${extraDays}d)`)]
      });
    }
  }
};
