const mongoose = require('mongoose');

const guildConfigSchema = new mongoose.Schema({
  guildId: { type: String, unique: true, required: true },
  prefix: { type: String, default: ',' },
  staffRoleId: { type: String, default: null },
  ordersCategoryId: { type: String, default: null },
  supportCategoryId: { type: String, default: null },
  transcriptChannelId: { type: String, default: null },
  logsChannelId: { type: String, default: null },
  vouchChannelId: { type: String, default: null },
  welcomeChannelId: { type: String, default: null },
  autoRoleId: { type: String, default: null }
});

const warrantySchema = new mongoose.Schema({
  orderId: { type: String, unique: true, required: true },
  key: { type: String, unique: true, required: true },
  userId: { type: String, required: true },
  service: { type: String, required: true },
  startedAt: { type: Number, required: true },
  expiresAt: { type: Number, required: true }
});

const vouchSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  userTag: { type: String, required: true },
  stars: { type: Number, min: 1, max: 5, required: true },
  service: { type: String, required: true },
  review: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const userStatusSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  afkReason: { type: String, default: null },
  afkSince: { type: Number, default: null },
  busyReason: { type: String, default: null },
  busySince: { type: Number, default: null }
});
userStatusSchema.index({ guildId: 1, userId: 1 }, { unique: true });

const warningSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  moderatorId: { type: String, required: true },
  reason: { type: String, required: true },
  createdAt: { type: Number, default: Date.now }
});

const inviteStatSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  total: { type: Number, default: 0 },
  regular: { type: Number, default: 0 },
  leaves: { type: Number, default: 0 },
  invitedBy: { type: String, default: null }
});
inviteStatSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = {
  GuildConfig: mongoose.models.GuildConfig || mongoose.model('GuildConfig', guildConfigSchema),
  Warranty: mongoose.models.Warranty || mongoose.model('Warranty', warrantySchema),
  Vouch: mongoose.models.Vouch || mongoose.model('Vouch', vouchSchema),
  UserStatus: mongoose.models.UserStatus || mongoose.model('UserStatus', userStatusSchema),
  Warning: mongoose.models.Warning || mongoose.model('Warning', warningSchema),
  InviteStat: mongoose.models.InviteStat || mongoose.model('InviteStat', inviteStatSchema)
};
