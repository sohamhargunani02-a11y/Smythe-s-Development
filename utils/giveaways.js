const fs = require('fs');
const path = require('path');
const { EmbedBuilder } = require('discord.js');

const DATA_PATH = path.join(__dirname, '..', 'data', 'giveaways.json');
const GIVEAWAY_EMOJI = '\u{1F389}';
const THEME_COLOR = 0x9333ea;

function loadGiveaways() {
  try {
    if (!fs.existsSync(DATA_PATH)) return { items: {} };
    const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    return parsed && typeof parsed === 'object' ? { items: parsed.items || {} } : { items: {} };
  } catch {
    return { items: {} };
  }
}

function saveGiveaways(data) {
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function parseDurationMs(input) {
  const m = String(input || '')
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*(s|sec|m|min|h|hr|d|day|days|w|wk|week|weeks)$/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  if (unit.startsWith('s')) return val * 1000;
  if (unit.startsWith('m')) return val * 60 * 1000;
  if (unit.startsWith('h')) return val * 60 * 60 * 1000;
  if (unit.startsWith('d')) return val * 24 * 60 * 60 * 1000;
  if (unit.startsWith('w')) return val * 7 * 24 * 60 * 60 * 1000;
  return null;
}

function pickWinners(userIds, count) {
  const pool = [...new Set(userIds)];
  const winners = [];
  while (winners.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    winners.push(pool.splice(idx, 1)[0]);
  }
  return winners;
}

async function finishGiveaway(client, messageId, reroll = false) {
  const store = loadGiveaways();
  const g = store.items[messageId];
  if (!g) return { ok: false, reason: 'Giveaway not found.' };

  const channel = await client.channels.fetch(g.channelId).catch(() => null);
  if (!channel) return { ok: false, reason: 'Giveaway channel not found.' };

  const msg = await channel.messages.fetch(messageId).catch(() => null);
  if (!msg) return { ok: false, reason: 'Giveaway message not found.' };

  const reaction = msg.reactions.cache.get(GIVEAWAY_EMOJI);
  const users = reaction ? await reaction.users.fetch() : new Map();
  const entrants = [...users.values()].filter((u) => !u.bot).map((u) => u.id);

  const winners = pickWinners(entrants, g.winnerCount);
  g.ended = true;
  g.winners = winners;
  store.items[messageId] = g;
  saveGiveaways(store);

  const winnerText = winners.length ? winners.map((id) => `<@${id}>`).join(', ') : 'No valid entrants';
  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setTitle(reroll ? 'Giveaway Rerolled' : 'Giveaway Ended')
    .setDescription(`**Prize:** ${g.prize}\n**Winners:** ${winnerText}\n**Hosted by:** <@${g.hostId}>`)
    .setFooter({ text: 'Powered By GxY Hosting' });

  await msg.edit({ embeds: [embed] }).catch(() => {});
  await channel.send(
    winners.length
      ? `${GIVEAWAY_EMOJI} ${reroll ? 'Rerolled winners' : 'Congratulations'} ${winnerText} for **${g.prize}**!`
      : `Giveaway for **${g.prize}** ended with no valid entrants.`
  );

  return { ok: true, winners };
}

async function handleGiveawayCommand(message, cmdName, args) {
  if (!['gstart', 'gend', 'greroll'].includes(cmdName)) return false;

  const isHost =
    message.member?.permissions?.has('ManageGuild') ||
    message.author.id === '1369578786865287259' ||
    (message.author.username || '').toLowerCase() === 'anonymouse25641';

  if (!isHost) {
    await message.reply('You do not have permission to manage giveaways.');
    return true;
  }

  if (cmdName === 'gstart') {
    const durationMs = parseDurationMs(args[0]);
    const winnerCount = Math.max(1, parseInt(args[1], 10) || 1);
    const prize = args.slice(2).join(' ').trim();

    if (!durationMs || !prize) {
      await message.reply('Usage: `,gstart <duration> <winners> <prize>` (e.g. `,gstart 1h 2 Nitro`)');
      return true;
    }

    const endsAt = Date.now() + durationMs;
    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setTitle(`${GIVEAWAY_EMOJI} Giveaway Live`)
      .setDescription(
        [
          `**Prize:** ${prize}`,
          `**Winners:** ${winnerCount}`,
          `**Hosted by:** ${message.author}`,
          `**Ends:** <t:${Math.floor(endsAt / 1000)}:R>`,
          '',
          `React with ${GIVEAWAY_EMOJI} to enter.`,
        ].join('\n')
      )
      .setFooter({ text: 'Powered By GxY Hosting' });

    const msg = await message.channel.send({ embeds: [embed] });
    await msg.react(GIVEAWAY_EMOJI).catch(() => {});

    const store = loadGiveaways();
    store.items[msg.id] = {
      messageId: msg.id,
      channelId: message.channel.id,
      guildId: message.guild.id,
      hostId: message.author.id,
      prize,
      winnerCount,
      endsAt,
      ended: false,
      winners: [],
    };
    saveGiveaways(store);

    setTimeout(() => {
      const current = loadGiveaways().items[msg.id];
      if (current && !current.ended) {
        finishGiveaway(message.client, msg.id, false).catch(() => {});
      }
    }, Math.min(durationMs, 2147483647));

    return true;
  }

  const targetId = (args[0] || '').trim();
  if (!targetId) {
    await message.reply(`Usage: \`,${cmdName} <messageId>\``);
    return true;
  }

  const res = await finishGiveaway(message.client, targetId, cmdName === 'greroll');
  if (!res.ok) {
    await message.reply(res.reason);
  }
  return true;
}

function resumeGiveaways(client) {
  const store = loadGiveaways();
  const now = Date.now();
  for (const g of Object.values(store.items)) {
    if (g.ended) continue;
    const remaining = g.endsAt - now;
    if (remaining <= 0) {
      finishGiveaway(client, g.messageId, false).catch(() => {});
    } else {
      setTimeout(() => {
        const current = loadGiveaways().items[g.messageId];
        if (current && !current.ended) {
          finishGiveaway(client, g.messageId, false).catch(() => {});
        }
      }, Math.min(remaining, 2147483647));
    }
  }
}

module.exports = {
  handleGiveawayCommand,
  resumeGiveaways,
};
