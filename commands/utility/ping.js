const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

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
      .setDescription(`WebSocket Latency: **${wsPing}ms**`)
      .setTimestamp();

    if (isSlash) {
      return source.reply({ embeds: [embed] }).catch(() => {});
    }
    return source.reply({ embeds: [embed] }).catch(() => {});
  }
};
