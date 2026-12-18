const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');

const FOUNDER_USER_ID = '1369578786865287259';
const FOUNDER_USERNAME = 'anonymouse25641';

const STAFF_LADDER = [
  { level: 1, name: 'TRIAL MODERATOR', roleId: '1580944931604930671', goal: 15 },
  { level: 2, name: 'MODERATOR', roleId: '1580944876940300451', goal: 35 },
  { level: 3, name: 'SENIOR MODERATOR', roleId: '1580944800729927801', goal: 60 },
  { level: 4, name: 'HEAD MODERATOR', roleId: '1580944724833861703', goal: 100 },
  { level: 5, name: 'STAFF MANAGER', roleId: '1580944264677036032', goal: 150 },
  { level: 6, name: 'ADMIN', roleId: '1580944380045303869', goal: 220 },
  { level: 7, name: 'SENIOR ADMIN', roleId: '1580944149035618377', goal: 300 },
  { level: 8, name: 'LEAD BOT DEVELOPER', roleId: '1580944085999554641', goal: 500 }
];

function getRankInfo({ user, member, claimedCount = 0, isAdmin = false }) {
  const usernameLower = (user?.username || '').toLowerCase();
  if (user?.id === FOUNDER_USER_ID || usernameLower === FOUNDER_USERNAME) {
    return {
      currentRank: 'FOUNDER',
      nextRank: 'MAX RANK',
      goal: Math.max(claimedCount, 100),
      progress: 1
    };
  }

  // Match highest role held from the 8-tier staff ladder
  if (member?.roles?.cache) {
    for (let i = STAFF_LADDER.length - 1; i >= 0; i--) {
      if (member.roles.cache.has(STAFF_LADDER[i].roleId)) {
        const current = STAFF_LADDER[i];
        const next = STAFF_LADDER[i + 1];
        return {
          currentRank: current.name,
          nextRank: next ? next.name : 'MAX RANK',
          goal: current.goal,
          progress: next ? Math.min(claimedCount / current.goal, 1) : 1
        };
      }
    }
  }

  if (isAdmin) {
    return {
      currentRank: 'ADMIN',
      nextRank: 'SENIOR ADMIN',
      goal: Math.max(claimedCount, 220),
      progress: Math.min(claimedCount / 220, 1)
    };
  }

  return {
    currentRank: 'STAFF TEAM',
    nextRank: 'TRIAL MODERATOR',
    goal: 15,
    progress: Math.min(claimedCount / 15, 1)
  };
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

async function generateStaffClaimCard({
  user,
  member,
  claimed = 1,
  closed = 0,
  rating = 'N/A',
  tenureDays = 1,
  xp = 150,
  isAdmin = false
}) {
  const width = 920;
  const height = 310;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Outer rounded card clip
  drawRoundedRect(ctx, 6, 6, width - 12, height - 12, 28);
  ctx.save();
  ctx.clip();

  // Pure Obsidian / Pitch-Black diagonal gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#1C1C22');
  bgGrad.addColorStop(0.35, '#111115');
  bgGrad.addColorStop(0.7, '#09090B');
  bgGrad.addColorStop(1, '#040405');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle dark geometric diagonal overlay
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.beginPath();
  ctx.moveTo(430, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, height);
  ctx.lineTo(250, height);
  ctx.closePath();
  ctx.fill();

  // Top-right spaced server header: G X Y   H O S T I N G
  ctx.fillStyle = 'rgba(235, 235, 240, 0.72)';
  ctx.font = '700 15px Sans';
  ctx.textAlign = 'right';
  ctx.fillText('G X Y   H O S T I N G', width - 34, 38);

  // Left circular avatar with crisp silver-white glow
  const avatarX = 122;
  const avatarY = 155;
  const avatarRadius = 88;

  ctx.save();
  ctx.shadowColor = 'rgba(255, 255, 255, 0.45)';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#E4E4E7';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  try {
    const avatarUrl = user.displayAvatarURL({ extension: 'png', size: 256 });
    const img = await loadImage(avatarUrl);
    ctx.drawImage(
      img,
      avatarX - avatarRadius,
      avatarY - avatarRadius,
      avatarRadius * 2,
      avatarRadius * 2
    );
  } catch {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(
      avatarX - avatarRadius,
      avatarY - avatarRadius,
      avatarRadius * 2,
      avatarRadius * 2
    );
  }
  ctx.restore();

  // Crisp white/silver border around avatar
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius + 2, 0, Math.PI * 2);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#F4F4F5';
  ctx.stroke();

  // Staff display name
  const leftColX = 245;
  const displayName = (member?.displayName || user.username || 'Staff Member').slice(0, 21);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 35px Sans';
  ctx.fillText(displayName, leftColX, 95);

  // Rank pill badge on right (Founder or actual Discord Staff Role)
  const rankInfo = getRankInfo({ user, member, claimedCount: claimed, isAdmin });
  const isFounder = rankInfo.currentRank === 'FOUNDER';

  const pillW = Math.max(205, rankInfo.currentRank.length * 12 + 44);
  const pillH = 44;
  const pillX = width - pillW - 34;
  const pillY = 58;

  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
  ctx.fillStyle = isFounder ? '#FFFFFF' : 'rgba(18, 18, 22, 0.95)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isFounder ? '#FFFFFF' : 'rgba(244, 244, 245, 0.8)';
  ctx.stroke();

  ctx.fillStyle = isFounder ? '#09090B' : '#FFFFFF';
  ctx.font = '800 14px Sans';
  ctx.textAlign = 'center';
  ctx.fillText(rankInfo.currentRank, pillX + pillW / 2, pillY + 27);

  // Subtitle: ID <userId> • STAFF FOR <days> D
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(161, 161, 170, 0.85)';
  ctx.font = '600 15px Sans';
  ctx.fillText(`ID ${user.id}  •  STAFF FOR ${tenureDays} D`, leftColX, 130);

  // 4 Stat Columns: CLAIMED | CLOSED | RATING | TENURE
  const stats = [
    { label: 'CLAIMED', value: String(claimed) },
    { label: 'CLOSED', value: String(closed) },
    { label: 'RATING', value: String(rating) },
    { label: 'TENURE', value: `${tenureDays} D` }
  ];

  const colWidth = 158;
  const statsTopY = 175;

  stats.forEach((stat, idx) => {
    const x = leftColX + idx * colWidth;

    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 18, statsTopY - 12);
      ctx.lineTo(x - 18, statsTopY + 46);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(161, 161, 170, 0.8)';
    ctx.font = '700 13px Sans';
    ctx.textAlign = 'left';
    ctx.fillText(stat.label, x, statsTopY);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px Sans';
    ctx.fillText(stat.value, x, statsTopY + 38);
  });

  // Bottom progress section
  const barY = 266;
  const barW = width - leftColX - 34;
  const barH = 10;

  ctx.fillStyle = 'rgba(161, 161, 170, 0.82)';
  ctx.font = '700 13px Sans';
  ctx.textAlign = 'left';
  ctx.fillText(`NEXT RANK  •  ${rankInfo.nextRank}`, leftColX, barY - 12);

  ctx.textAlign = 'right';
  ctx.fillText(
    `${claimed}/${rankInfo.goal} CLAIMED  •  ${xp} XP`,
    leftColX + barW,
    barY - 12
  );

  // Track background
  drawRoundedRect(ctx, leftColX, barY, barW, barH, 5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fill();

  // Active white progress bar + dot
  const fillW = Math.max(16, Math.round(barW * rankInfo.progress));
  drawRoundedRect(ctx, leftColX, barY, fillW, barH, 5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(leftColX + fillW, barY + barH / 2, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.restore();

  // Outer sleek silver-white border stroke
  drawRoundedRect(ctx, 6, 6, width - 12, height - 12, 28);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(244, 244, 245, 0.85)';
  ctx.stroke();

  const buffer = await canvas.encode('png');
  return new AttachmentBuilder(buffer, { name: 'gxy-staff-claim.png' });
}

module.exports = { generateStaffClaimCard };