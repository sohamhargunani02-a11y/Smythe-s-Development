const { EmbedBuilder } = require('discord.js');

const BW_THEME = {
  black: '#111214',
  white: '#F8F9FA',
  silver: '#D0D5DD',
  footer: 'GxY Hosting || Utility • Black & White Edition'
};

function makeEmbed(client, { variant = 'dark', title, description, fields = [], thumbnail, author, image, timestamp = true } = {}) {
  const brand = client?.brand || {};
  const color = variant === 'light'
    ? (brand.white || BW_THEME.white)
    : (brand.black || BW_THEME.black);

  const embed = new EmbedBuilder()
    .setColor(color)
    .setFooter({
      text: brand.footer || BW_THEME.footer,
      iconURL: client?.user?.displayAvatarURL?.() || undefined
    });

  if (author) embed.setAuthor(author);
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (image) embed.setImage(image);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  if (timestamp) embed.setTimestamp();

  return embed;
}

module.exports = {
  BW_THEME,
  makeEmbed
};